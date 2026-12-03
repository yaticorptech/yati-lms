/**
 * @author Preethesh Kulal
 * @description Admin CRUD for student accounts including bulk upload and QR card assignment
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const Progress = require('../models/Progress');
const { sendEmail } = require('../utils/emailService');
const XLSX = require('xlsx');
const Card = require('../models/Card');
const { isVerified, verifiedFields } = require('../services/cardVerification');
const Course = require('../models/Course');
/**
 * Required for its side effect: registering the Organization model.
 *
 * `User.organizationId` declares `ref: 'Organization'`, and the two reads below
 * populate it. Mongoose resolves a ref by looking the model up on the connection
 * at query time, so if nothing has required it yet the populate throws
 * MissingSchemaError. The running server happens to mount src/organizations
 * before this, but a test — or any future entry point — that loads only the
 * admin routes would not, and the student list would 500. Naming the dependency
 * here makes it true wherever this controller is loaded.
 */
require('../organizations/models/Organization');

/**
 * @desc    Get all users
 * @route   GET /api/admin/users
 * @access  Private/Admin
 *
 * Still answers with a plain array, as it always has, so the admin student list
 * keeps working untouched. What is new is `organization` on each row — the name
 * and code of the institution the student belongs to, or null for the majority
 * who joined on their own — and an optional `?organizationId=` filter behind it.
 *
 * `organizationId=none` asks for the students who belong to no organization,
 * which is a real thing to want to see and cannot be expressed by an id.
 */
const getUsers = async (req, res) => {
    try {
        const { organizationId } = req.query;
        const filter = {};

        if (organizationId === 'none') {
            filter.organizationId = null;
        } else if (organizationId) {
            // A malformed id should read as "no students", not as a 500.
            if (!mongoose.Types.ObjectId.isValid(organizationId)) return res.json([]);
            filter.organizationId = organizationId;
        }

        const users = await User.find(filter)
            .select('-password')
            .populate('organizationId', 'name orgCode status')
            .lean();

        // Welcome bonus: paid (by passport or by an admin), or asked for without a passport.
        const ids = users.map((u) => u._id);
        const [paidIds, askedIds] = await Promise.all([
            require('../rewards/models').WalletTransaction.distinct('userId', { userId: { $in: ids }, referenceKey: 'starting-credit' }),
            require('../models/PassportRequest').distinct('userId', { userId: { $in: ids }, status: 'pending' })
        ]);
        const paid = new Set(paidIds.map(String));
        const asked = new Set(askedIds.map(String));
        // The AI Passport linked to each student: by account, or by their card number.
        const digits = (n) => String(n || '').replace(/\D/g, '');
        const passports = await require('../models/Passport').find({ $or: [{ userId: { $in: ids } }, { cardNumber: { $in: users.map((u) => digits(u.cardNumber)).filter(Boolean) } }] }).select('code userId cardNumber').lean();
        const passportByUser = new Map(passports.filter((p) => p.userId).map((p) => [String(p.userId), p.code]));
        const passportByCard = new Map(passports.filter((p) => p.cardNumber).map((p) => [p.cardNumber, p.code]));

        res.json(users.map(({ organizationId: organization, ...user }) => ({
            ...user,
            bonusClaimed: paid.has(String(user._id)),
            bonusRequested: asked.has(String(user._id)),
            passportCode: passportByUser.get(String(user._id)) || passportByCard.get(digits(user.cardNumber)) || null,
            // Kept flat and named as the client reads it, rather than leaving a
            // populated document under the id's own key.
            organizationId: organization?._id || null,
            organization: organization
                ? { _id: organization._id, name: organization.name, orgCode: organization.orgCode, status: organization.status }
                : null
        })));
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Get user by ID
// @route   GET /api/admin/users/:id
// @access  Private/Admin
// @desc    Get user by ID
// @route   GET /api/admin/users/:id
// @access  Private/Admin
const getUserById = async (req, res) => {
    try {
        const user = await User.findById(req.params.id)
            .select('-password')
            .populate('organizationId', 'name orgCode status');

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // The institution this student belongs to, or null. Read off the
        // populated reference before it is flattened back to an id below, so the
        // shape the admin panel already consumes does not change.
        const organization = user.organizationId
            ? {
                _id: user.organizationId._id,
                name: user.organizationId.name,
                orgCode: user.organizationId.orgCode,
                status: user.organizationId.status
            }
            : null;

        // ✅ FIX: Safe Card lookup (keep capital CardNumber)
        const card = await Card.findOne({
            CardNumber: String(user.cardNumber).trim()
        });

        // ✅ FIX: Prefer user.qrNumber first (important)
        const userWithQR = {
            ...user.toObject(),
            qrNumber: user.qrNumber || card?.qrCodeNumber || 'N/A',
            organizationId: organization?._id || null,
            organization
        };

        // 🔽 ENROLLMENTS — populate and filter out orphans (deleted course/bundle)
        const rawEnrollments = await Enrollment.find({ userId: user._id })
            .populate('courseId', 'title thumbnail')
            .populate('bundleId', 'title courses');

        // Collect IDs of orphaned enrollments to clean up
        const orphanIds = rawEnrollments
            .filter(e => (e.type === 'Course' && !e.courseId) || (e.type === 'Bundle' && !e.bundleId))
            .map(e => e._id);

        // Delete orphans silently in background
        if (orphanIds.length > 0) {
            Enrollment.deleteMany({ _id: { $in: orphanIds } }).catch(() => {});
        }

        // Only keep enrollments where the referenced course/bundle still exists
        const enrollments = rawEnrollments.filter(e =>
            (e.type === 'Course' && e.courseId) || (e.type === 'Bundle' && e.bundleId)
        );

        // 🔽 PROGRESS — one row per course the student can reach, whether
        // enrolled in it directly or through a bundle, so the administrator
        // can see and set progress on every course the student has.
        const courseRows = new Map();
        enrollments
            .filter(e => e.type === 'Course' && e.courseId)
            .forEach(e => courseRows.set(e.courseId._id.toString(), { courseId: e.courseId._id.toString(), courseTitle: e.courseId.title || 'N/A', via: 'Course' }));

        const bundleCourseIds = new Set();
        enrollments
            .filter(e => e.type === 'Bundle' && e.bundleId)
            .forEach(e => (e.bundleId.courses || []).forEach(cid => {
                const key = cid.toString();
                if (!courseRows.has(key)) {
                    bundleCourseIds.add(key);
                    courseRows.set(key, { courseId: key, courseTitle: 'N/A', via: `Bundle: ${e.bundleId.title || 'Untitled'}` });
                }
            }));
        if (bundleCourseIds.size > 0) {
            const bundleCourses = await Course.find({ _id: { $in: Array.from(bundleCourseIds) } }).select('title').lean();
            bundleCourses.forEach(c => { const row = courseRows.get(c._id.toString()); if (row) row.courseTitle = c.title; });
            // A bundle can still point at a course that has since been deleted.
            const alive = new Set(bundleCourses.map(c => c._id.toString()));
            bundleCourseIds.forEach(key => { if (!alive.has(key)) courseRows.delete(key); });
        }

        const courseIds = Array.from(courseRows.keys());

        const progressDocs = await Progress.find({
            userId: user._id,
            courseId: { $in: courseIds }
        }).lean();

        const progressByCourse = {};
        progressDocs.forEach(p => {
            progressByCourse[p.courseId?.toString()] = p;
        });

        const progressSummary = Array.from(courseRows.values()).map(row => {
            const prog = progressByCourse[row.courseId] || {};

            return {
                ...row,
                percentage: Math.min(100, prog.percentage ?? 0),
                completedLessons: prog.completedLessons?.length ?? 0,
                passedQuizzes: prog.passedQuizzes?.length ?? 0,
                lastActivity: prog.updatedAt || null
            };
        });

        // ✅ FINAL RESPONSE
        res.json({
            user: userWithQR,
            enrollments,
            progressSummary
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: 'Server error',
            error: error.message
        });
    }
};


// @desc    Update user status (block/unblock)
// @route   PUT /api/admin/users/:id/status
// @access  Private/Admin
const updateUserStatus = async (req, res) => {
    try {
        const { status } = req.body; // 'active', 'inactive', 'blocked'
        const user = await User.findById(req.params.id);

        if (user) {
            user.status = status;
            const updatedUser = await user.save();
            // Never the password (hash) or reset token: the panel reads only the status.
            const { password: _pw, resetPasswordToken: _rt, resetPasswordExpiry: _re, ...safe } = updatedUser.toObject();
            res.json(safe);
        } else {
            res.status(404).json({ message: 'User not found' });
        }
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Add a user manually (optional fallback)
// @route   POST /api/admin/users
// @access  Private/Admin
const addUser = async (req, res) => {
    try {
        const { name, email, phone, cardNumber, cvv, qrCodeNumber, password } = req.body;
        if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(email)) {
            return res.status(400).json({ message: 'Enter a valid Gmail address' });
        }

        if (!/^[A-Za-z\s]+$/.test(name)) {
            return res.status(400).json({ message: 'Name must contain only alphabets' });
        }
        if (!/^\d{12}$/.test(cardNumber)) {
            return res.status(400).json({ message: 'Card Number must be exactly 12 digits' });
        }

        if (!phone) {
            return res.status(400).json({ message: 'Phone Number is mandatory' });
        }
        if (!/^\d{10}$/.test(phone)) {
            return res.status(400).json({ message: 'Phone number must be exactly 10 digits' });
        }

        if (!cardNumber || !cvv || !qrCodeNumber) {
            return res.status(400).json({ message: 'Card Number, CVV, and QR Code Number are required' });
        }
        const formattedCVV = String(cvv).toUpperCase();

        if (!/^[A-Z0-9]{5}$/.test(formattedCVV)) {
            return res.status(400).json({
                message: 'CVV must be exactly 5 uppercase alphanumeric characters'
            });
        }

        const userExists = await User.findOne({ $or: [{ email }, { cardNumber }] });

        if (userExists) {
            return res.status(400).json({ message: 'User with this email or card number already exists' });
        }

        const Card = require('../models/Card');
        const card = await Card.findOne({ CardNumber: cardNumber, CVV: formattedCVV, qrCodeNumber });

        if (!card) {
            return res.status(404).json({ message: 'Invalid Card Credentials or Card does not exist' });
        }

        if (card.status === 'used') {
            return res.status(400).json({ message: 'This Card has already been used to register an account' });
        }

        if (card.status === 'inactive') {
            return res.status(400).json({ message: 'This Card is marked as inactive and restricted from use' });
        }

        // Card is valid (either unactivated or activated), mark it as used.
        // An admin adding its holder verifies it, if a super admin had not yet.
        card.status = 'used';
        if (!isVerified(card)) Object.assign(card, verifiedFields(req.admin?._id, 'account'));
        await card.save();

       const user = await User.create({
    name,
    email,
    phone,
    cardNumber: cardNumber,
    serialNumber: card.SerialNumber || '',
    qrNumber: card.qrCodeNumber || '',
    password
});
        // A card an organization linked brings its holder into it.
        await require('../organizations/services/cardLink').joinLinkedOrganization(user._id, card);

        // Send Welcome Email
        try {
            const loginUrl = process.env.VITE_STUDENT_URL || 'http://localhost:5173';
            const emailHtml = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
                    <h2 style="color: #4F46E5;">Welcome to YATICORPX3!</h2>
                    <p>Hi <strong>${user.name}</strong>,</p>
                    <p>An administrator has created an account for you. Welcome aboard!</p>
                    <p>Here are your login details:</p>
                    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 15px 0;">
                        <p style="margin: 0 0 10px 0;"><strong>Username / Email:</strong> ${user.email}</p>
                        <p style="margin: 0;"><strong>Password:</strong> ${password}</p>
                    </div>
                    <p style="color: #d97706; font-size: 0.9em;">
                        <em>Please login and change your password as soon as possible for security purposes.</em>
                    </p>
                    <p style="margin-top: 25px;">
                        <a href="${loginUrl}" style="background-color: #4F46E5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">
                            Go to Student Dashboard
                        </a>
                    </p>
                    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;" />
                    <p style="font-size: 0.8em; color: #6b7280;">If you have any issues logging in, please contact your administrator or support.</p>
                </div>
            `;

            await sendEmail({
                to: user.email,
                toName: user.name,
                subject: 'Welcome to YATICORPX3! Your Account Details',
                htmlContent: emailHtml,
            });
        } catch (emailErr) {
            console.error('[Admin] Failed to send welcome email to newly created user:', emailErr);
            // We don't fail the request if the email fails, we just log it.
        }

        res.status(201).json({
            _id: user._id,
            name: user.name,
            email: user.email,
            cardNumber: user.cardNumber,
            status: user.status
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Delete a user
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
const deleteUser = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // 1. Delete all enrollments for this user
        await Enrollment.deleteMany({ userId: user._id });

        // 2. If user has a card number, reset its status to unactivated so it can be used again
        if (user.cardNumber) {
            // Import Card model dynamically if not at top, or just require it at top.
            // Assuming it's required at the top:
            const Card = require('../models/Card');
            const card = await Card.findOne({ CardNumber: user.cardNumber });
            if (card) {
                card.status = 'unactivated';
                await card.save();
            }
        }

        // 3. Their organization join requests. Left behind they were hidden
        //    from the organization's list but still counted in its pending
        //    badge (and a superadmin's "waiting" numbers), so the two disagreed.
        //    scripts/reportOrphanJoinRequests.js clears ones left by older deletes.
        await require('../organizations/models/JoinRequest').deleteMany({ userId: user._id });

        // 4. Delete the user document
        await User.findByIdAndDelete(req.params.id);

        res.json({ message: 'User removed successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Update a user
// @route   PUT /api/admin/users/:id
// @access  Private/Admin
const updateUser = async (req, res) => {
    try {
        const { name, email, phone, cardNumber, qrNumber, password, accountType, walletAccess, institution, className } = req.body;

        const user = await User.findById(req.params.id);


        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        if (email && !/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(email)) {
            return res.status(400).json({ message: 'Enter a valid Gmail address' });
        }
        if (name && !/^[A-Za-z\s]+$/.test(name)) {
            return res.status(400).json({ message: 'Name must contain only alphabets' });
        }
        if (cardNumber && !/^\d{12}$/.test(cardNumber)) {
            return res.status(400).json({ message: 'Card Number must be exactly 12 digits' });
        }
        // Validate phone number if provided
        if (phone && !/^\d{10}$/.test(phone)) {
            return res.status(400).json({ message: 'Phone number must be exactly 10 digits' });
        }

        // ✅ Update fields
        user.name = name || user.name;
        user.email = email || user.email;
        user.phone = phone || user.phone;
        user.cardNumber = cardNumber || user.cardNumber;

        // ✅ NEW: QR Number
        user.qrNumber = qrNumber || user.qrNumber;

        // Rewards: account type decides money eligibility, cohort labels feed
        // the institution/class leaderboards. Only known values are accepted.
        const ACCOUNT_TYPES = ['school_student', 'college_student', 'adult', 'professional', 'instructor'];
        if (accountType !== undefined) {
            if (!ACCOUNT_TYPES.includes(accountType)) return res.status(400).json({ message: 'Unknown account type' });
            user.accountType = accountType;
        }
        if (walletAccess !== undefined) {
            if (!['default', 'enabled', 'disabled'].includes(walletAccess)) return res.status(400).json({ message: 'walletAccess must be default, enabled or disabled' });
            user.walletAccess = walletAccess;
        }
        if (institution !== undefined) user.institution = String(institution).trim().slice(0, 120);
        if (className !== undefined) user.className = String(className).trim().slice(0, 60);

        // ✅ Password update (hashed via pre-save hook)
        if (password) {
            user.password = password;
        }

        const updatedUser = await user.save();

        // ✅ Send response (include qrNumber)
       res.json({
    _id: updatedUser._id,
    name: updatedUser.name,
    email: updatedUser.email,
    phone: updatedUser.phone,
    cardNumber: updatedUser.cardNumber,
    qrNumber: updatedUser.qrNumber, // ✅ ADD THIS LINE
    status: updatedUser.status
});

    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

/**
 * @desc    A student's current password, as text
 * @route   GET /api/admin/users/:id/password
 * @access  Private/Admin
 *
 * Read from the sealed copy kept beside the hash (models/User.js). An account
 * hashed before that copy existed has none until the student next signs in, and
 * answers `available: false` rather than a wrong password. Fetched only when the
 * admin presses Show, never part of the student list or detail, and every read
 * is logged with who asked.
 */
const getUserPassword = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'User not found' });
        const user = await User.findById(req.params.id).select('+passwordSealed password cardNumber');
        if (!user) return res.status(404).json({ message: 'User not found' });

        const password = await user.readablePassword();
        console.info(`[admin] ${req.admin.email} (${req.admin._id}) viewed the password of student ${user._id} (card ${user.cardNumber})${password ? '' : ' — not available'}`);

        res.set('Cache-Control', 'no-store');
        if (!password) {
            return res.json({ available: false, message: 'Not available yet: it will show after the student next signs in, or set a new one with Edit.' });
        }
        res.json({ available: true, password });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Reset a user's course progress
// @route   DELETE /api/admin/users/:id/progress/:courseId
// @access  Private/Admin
const resetProgress = async (req, res) => {
    try {
        const { id, courseId } = req.params;
        const result = await Progress.findOneAndDelete({ userId: id, courseId });
        if (!result) {
            return res.status(404).json({ message: 'No progress record found for this user and course.' });
        }
        res.json({ message: 'Course progress has been reset successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// @desc    Bulk add users via Excel
// @route   POST /api/admin/users/bulk
// @access  Private/Admin
const bulkAddUsers = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }

        const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        if (data.length === 0) {
            return res.status(400).json({ message: 'Excel file is empty' });
        }

        const results = {
            successCount: 0,
            failedCount: 0,
            errors: []
        };

        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const rowIndex = i + 2; // +1 for 0-indexed, +1 for header row
            const { Name, Email, Phone, CardNumber, CVV, QRCodeNumber, Password } = row;
            // 🔧 Normalize all inputs
            const formattedCVV = String(CVV).toUpperCase();
            const formattedCardNumber = String(CardNumber);
            const formattedPhone = String(Phone);



            try {


                // ✅ Required fields
                if (!Name || !Email || !Phone || !CardNumber || !CVV || !QRCodeNumber || !Password) {
                    throw new Error(`Missing required fields at row ${rowIndex}`);
                }

                // ✅ NAME
                if (!/^[A-Za-z\s]+$/.test(Name)) {
                    throw new Error(`Name must contain only alphabets at row ${rowIndex}`);
                }

                // ✅ EMAIL
                if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(Email)) {
                    throw new Error(`Invalid Gmail format at row ${rowIndex}`);
                }

                // ✅ PHONE
                if (!/^\d{10}$/.test(formattedPhone)) {
                    throw new Error(`Phone must be exactly 10 digits at row ${rowIndex}`);
                }

                // ✅ CARD
                if (!/^\d{12}$/.test(formattedCardNumber)) {
                    throw new Error(`Card Number must be exactly 12 digits at row ${rowIndex}`);
                }
                // Basic validation
                if (!Name || !Email || !Phone || !CardNumber || !CVV || !QRCodeNumber || !Password) {
                    throw new Error(`Missing required fields at row ${rowIndex}`);
                }

                if (!Email.toLowerCase().endsWith('@gmail.com')) {
                    throw new Error(`Only @gmail.com email addresses are allowed at row ${rowIndex}`);
                }
                // 🔒 Validate CVV: must be exactly 5 uppercase alphanumeric characters
                if (!/^[A-Z0-9]{5}$/.test(formattedCVV)) {
                    throw new Error(`CVV must be 5 characters long and contain only uppercase letters and numbers at row ${rowIndex}`);
                }

                // Check for existing user
                const userExists = await User.findOne({ $or: [{ email: Email }, { cardNumber: String(CardNumber) }] });
                if (userExists) {
                    throw new Error(`User with email ${Email} or card number ${CardNumber} already exists`);
                }

                // Validate Card
                const card = await Card.findOne({ CardNumber: formattedCardNumber, CVV: formattedCVV, qrCodeNumber: String(QRCodeNumber) });
                if (!card) {
                    throw new Error(`Invalid Card Credentials for card ${CardNumber} at row ${rowIndex}`);
                }

                if (card.status === 'used') {
                    throw new Error(`Card ${CardNumber} is already used at row ${rowIndex}`);
                }

                if (card.status === 'inactive') {
                    throw new Error(`Card ${CardNumber} is inactive at row ${rowIndex}`);
                }

                // Create User. Adding its holder verifies the card, as above.
                card.status = 'used';
                if (!isVerified(card)) Object.assign(card, verifiedFields(req.admin?._id, 'account'));
                await card.save();
                                        const user = await User.create({
                            name: Name,
                            email: Email,
                            phone: Phone,
                            cardNumber: String(CardNumber),
                            serialNumber: card.SerialNumber || '',
                            qrNumber: card.qrCodeNumber || '',
                            password: Password
                        });
                        // A card an organization linked brings its holder into it.
                        await require('../organizations/services/cardLink').joinLinkedOrganization(user._id, card);


                // Send Welcome Email (individual for now, consider batching if needed later)
                try {
                    const loginUrl = process.env.VITE_STUDENT_URL || 'http://localhost:5173';
                    const emailHtml = `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
                            <h2 style="color: #4F46E5;">Welcome to YATICORPX3!</h2>
                            <p>Hi <strong>${user.name}</strong>,</p>
                            <p>An administrator has created an account for you via bulk upload. Welcome aboard!</p>
                            <p>Here are your login details:</p>
                            <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 15px 0;">
                                <p style="margin: 0 0 10px 0;"><strong>Username / Email:</strong> ${user.email}</p>
                                <p style="margin: 0;"><strong>Password:</strong> ${Password}</p>
                            </div>
                            <p style="color: #d97706; font-size: 0.9em;">
                                <em>Please login and change your password as soon as possible for security purposes.</em>
                            </p>
                            <p style="margin-top: 25px;">
                                <a href="${loginUrl}" style="background-color: #4F46E5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">
                                    Go to Student Dashboard
                                </a>
                            </p>
                            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;" />
                            <p style="font-size: 0.8em; color: #6b7280;">If you have any issues logging in, please contact your administrator or support.</p>
                        </div>
                    `;

                    await sendEmail({
                        to: user.email,
                        toName: user.name,
                        subject: 'Welcome to YATICORPX3! Your Account Details',
                        htmlContent: emailHtml,
                    });
                } catch (emailErr) {
                    console.error(`[BulkUpload] Failed to send welcome email to ${Email}:`, emailErr);
                }

                results.successCount++;
            } catch (rowErr) {
                results.failedCount++;
                results.errors.push({
                    row: rowIndex,
                    email: Email || 'N/A',
                    message: rowErr.message
                });
            }
        }

        res.status(200).json({
            message: `Bulk upload completed with ${results.successCount} successes and ${results.failedCount} failures.`,
            results
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error during bulk upload', error: error.message });
    }
};

/** How long the admin panel's link stays usable, and how long the session it opens lasts. */
const ACCESS_CODE_TTL_MS = 2 * 60 * 1000;
const ADMIN_VIEW_SESSION = '2h';
const hashAccessCode = (code) => require('crypto').createHash('sha256').update(String(code)).digest('hex');

/**
 * @desc    Open a student's own dashboard, signed in as them
 * @route   POST /api/admin/users/:id/dashboard-access
 * @access  Private/SuperAdmin
 *
 * Answers with a one-time code, not a session: the admin panel opens the
 * student app at /admin-access#code=…, and the student app trades the code
 * for the session at POST /api/auth/admin-access/exchange (below). The code
 * lasts two minutes and works once (models/AdminAccessCode.js), so the link
 * cannot be passed around, and a link nobody's admin asked for signs nobody
 * in. It used to carry the two-hour token itself, and the student app saved
 * any token that arrived that way.
 */
const openStudentDashboard = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'User not found' });
        const user = await User.findById(req.params.id).select('name status');
        if (!user) return res.status(404).json({ message: 'User not found' });
        if (user.status !== 'active') {
            return res.status(400).json({ message: 'This student is blocked. Unblock them to open their dashboard.' });
        }

        const AdminAccessCode = require('../models/AdminAccessCode');
        const code = require('crypto').randomBytes(24).toString('base64url');
        await AdminAccessCode.create({
            codeHash: hashAccessCode(code),
            userId: user._id,
            adminId: req.admin._id,
            adminName: req.admin.name || 'Super Admin',
            expiresAt: new Date(Date.now() + ACCESS_CODE_TTL_MS)
        });

        res.json({ code, expiresInSeconds: ACCESS_CODE_TTL_MS / 1000, name: user.name });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

/**
 * @desc    Trade the admin panel's one-time code for the student's session
 * @route   POST /api/auth/admin-access/exchange
 * @access  Public (rate-limited) — the code is the credential
 *
 * Returns the same payload the student login does, with a token that lasts two
 * hours rather than thirty days and names the superadmin who asked for it
 * (`impersonatedBy`). It is not a sign-in by the student, so `loginCount` is
 * left alone — otherwise the student's own next visit would be greeted as a
 * returning one, and the count the dashboard shows would be wrong. Each opening
 * is logged.
 *
 * Claiming the code and marking it spent is one atomic update, so a code sent
 * twice at the same moment still opens one session.
 */
const exchangeAdminAccess = async (req, res) => {
    try {
        const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
        const gone = () => res.status(410).json({
            code: 'ACCESS_CODE_INVALID',
            message: 'This link has expired or was already used. Go back to the admin panel and press Dashboard again.'
        });
        if (!code || code.length > 100) return gone();

        const AdminAccessCode = require('../models/AdminAccessCode');
        const grant = await AdminAccessCode.findOneAndUpdate(
            { codeHash: hashAccessCode(code), usedAt: null, expiresAt: { $gt: new Date() }, kind: { $ne: 'teacher' } },
            { $set: { usedAt: new Date() } },
            { returnDocument: 'after' }
        ).lean();
        if (!grant) return gone();

        // Both ends are checked again now, not just when the code was made:
        // a student blocked, or an administrator demoted, in between is not let in.
        const Admin = require('../models/Admin');
        const [user, admin] = await Promise.all([
            User.findById(grant.userId).select('-password'),
            Admin.findById(grant.adminId).select('name email role')
        ]);
        if (!admin || admin.role !== 'superadmin') return gone();
        if (!user) return res.status(404).json({ message: 'That student no longer exists.' });
        if (user.status !== 'active') {
            return res.status(400).json({ message: 'This student is blocked. Unblock them to open their dashboard.' });
        }

        const jwt = require('jsonwebtoken');
        const token = jwt.sign(
            { id: user._id, role: 'student', impersonatedBy: String(admin._id) },
            process.env.JWT_SECRET,
            { expiresIn: ADMIN_VIEW_SESSION }
        );
        console.log(`[admin] ${admin.name || admin.email} (${admin._id}) opened the dashboard of student ${user.cardNumber} (${user._id})`);

        res.json({
            _id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            cardNumber: user.cardNumber,
            profilePicture: user.profilePicture || '',
            credits: user.credits || 0,
            xp: user.xp || 0,
            level: user.level || 1,
            loginCount: user.loginCount || 0,
            role: 'student',
            token,
            viewedBy: grant.adminName || admin.name || 'Super Admin'
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

module.exports = {
    hashAccessCode, ACCESS_CODE_TTL_MS, ADMIN_VIEW_SESSION,
    openStudentDashboard,
    exchangeAdminAccess,
    getUsers,
    getUserById,
    updateUserStatus,
    addUser,
    deleteUser,
    updateUser,
    resetProgress,
    bulkAddUsers,
    getUserPassword
};
