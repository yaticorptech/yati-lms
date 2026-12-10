/**
 * @author Preethesh Kulal
 * @description Student management: add/edit/delete students with QR-only card flow
 */
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import StudentDevicesCard from '../components/StudentDevicesCard';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { UserCheck, UserSearch, Upload, Download, QrCode, Lock, Camera, Keyboard, Eye, EyeOff, Copy, Gift, Loader2, BookMarked } from 'lucide-react';
import * as XLSX from 'xlsx';
import PasswordStrengthChecker from '../components/PasswordStrengthChecker';
import { Html5Qrcode } from 'html5-qrcode';
import { stopReader } from '../utils/qrReader';
import useAutoRefresh from '../hooks/useAutoRefresh';
import Select from '../components/Select';
import { useAuth } from '../context/AuthContext';
import { studentAppUrl } from '../utils/studentUrl';
import { isNative } from '../native/platform';

/** The student app, where "Dashboard" opens a student's own view. */
const STUDENT_APP = studentAppUrl('http://localhost:5173');

// The same four actions on the table row and on the phone card.
/**
 * Wallet balance without an AI Passport book (superadmins). Switch on adds it, switch
 * off takes it back out (each confirmed first); on reads "Claimed". Its own column.
 */
const WalletSwitch = ({ user, onToggle }) => (
    <span className="inline-flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
        <button
            type="button"
            role="switch"
            aria-checked={!!user.bonusClaimed}
            aria-label={`Wallet balance without passport for ${user.name}`}
            onClick={() => onToggle(user)}
            title={user.bonusClaimed ? 'Claimed — switch off to take the balance back' : user.bonusRequested ? `${user.name} asked for the wallet balance` : 'Add the wallet balance without an AI Passport'}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 ${user.bonusClaimed ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-slate-300 hover:bg-slate-400'}`}
        >
            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${user.bonusClaimed ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
        </button>
        <span className="flex flex-col leading-tight">
            <span className={`text-xs font-bold ${user.bonusClaimed ? 'text-emerald-600' : 'text-slate-500'}`}>{user.bonusClaimed ? 'Claimed' : 'Not claimed'}</span>
            {!user.bonusClaimed && user.bonusRequested && <span className="mt-0.5 w-fit rounded-full bg-amber-500 px-1.5 py-px text-[10px] font-bold text-white">Asked</span>}
            {user.passportCode
                ? <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500" title="AI Passport linked to this student's card"><BookMarked size={11} className="shrink-0 text-emerald-600" aria-hidden /><span className="font-mono tracking-wide text-slate-700">{user.passportCode}</span></span>
                : <span className="mt-0.5 text-[11px] text-slate-400">No passport</span>}
        </span>
    </span>
);

const UserActions = ({ user, onManage, onEdit, onToggle, onDelete, onOpenDashboard }) => (
    <>
        {/* Superadmins only (onOpenDashboard is absent otherwise), and only
            for an active student: a blocked one cannot be signed in as. */}
        {onOpenDashboard && user.status === 'active' && (
            <button
                onClick={() => onOpenDashboard(user)}
                title={`Open ${user.name}'s dashboard in a new tab, signed in as them`}
                className="text-violet-600 hover:text-violet-800 font-medium text-sm transition-colors"
            >
                Dashboard
            </button>
        )}
        <button
            onClick={() => onManage(user)}
            className="text-indigo-600 hover:text-indigo-900 font-medium text-sm transition-colors"
        >
            Manage
        </button>
        <button
            onClick={() => onEdit(user)}
            className="text-slate-500 hover:text-indigo-600 font-medium text-sm transition-colors"
        >
            Edit
        </button>
        <button
            onClick={() => onToggle(user)}
            className={`${user.status === 'active' ? 'text-orange-500 hover:text-orange-700' : 'text-emerald-500 hover:text-emerald-700'} font-medium text-sm transition-colors`}
        >
            {user.status === 'active' ? 'Block' : 'Unblock'}
        </button>
        <button
            onClick={() => onDelete(user)}
            className="text-red-500 hover:text-red-700 font-medium text-sm transition-colors"
        >
            Delete
        </button>
    </>
);

const StatusBadge = ({ status }) => (
    <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
        {status}
    </span>
);

const Users = () => {
    const { admin } = useAuth();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);
    const [userDetails, setUserDetails] = useState(null);
    // The open student's password, fetched only when Show is pressed:
    // null (hidden) | { loading } | { password } | { message } (not available).
    const [studentPassword, setStudentPassword] = useState(null);
    const [passwordCopied, setPasswordCopied] = useState(false);
    // Whose password the request in flight is for, so a reply that arrives
    // after the admin has moved to another student is dropped.
    const passwordRequestFor = useRef(null);
    const [courses, setCourses] = useState([]);
    const [selectedAssignId, setSelectedAssignId] = useState('');

    const [search, setSearch] = useState('');
    // Every organization on the platform, for the filter dropdown, plus which
    // one is selected. '' is all of them, 'none' is the students who belong to
    // no organization.
    const [organizations, setOrganizations] = useState([]);
    const [orgFilter, setOrgFilter] = useState('');

    // invalid entry interactive popup 
    const [showAlert, setShowAlert] = useState(false);
    const [alertMessage, setAlertMessage] = useState('');
    const [alertType, setAlertType] = useState('error');

    // Delete User Modal State
    const [showDeleteUserModal, setShowDeleteUserModal] = useState(false);
    const [userToDelete, setUserToDelete] = useState(null);

    // Remove Enrollment Modal State
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [enrollmentToDelete, setEnrollmentToDelete] = useState(null);

    // Reset Progress Confirm State
    const [showResetModal, setShowResetModal] = useState(false);
    const [enrollmentToReset, setEnrollmentToReset] = useState(null);
    const [resetLoading, setResetLoading] = useState(false);

    // Set Progress Modal State
    const [showProgressModal, setShowProgressModal] = useState(false);
    const [progressDetail, setProgressDetail] = useState(null);
    const [progressDetailLoading, setProgressDetailLoading] = useState(false);
    const [progressMode, setProgressMode] = useState('percentage'); // 'percentage' | 'lessons'
    const [progressPercent, setProgressPercent] = useState(0);
    const [progressLessons, setProgressLessons] = useState([]);
    const [progressSaving, setProgressSaving] = useState(false);
    const [progressError, setProgressError] = useState('');

    // New User Form State
    const [showAddModal, setShowAddModal] = useState(false);
    const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', password: '' });

    // Add Student QR state
    const [addQrCode, setAddQrCode] = useState('');
    const [addQrValidated, setAddQrValidated] = useState(false);
    const [addQrValidating, setAddQrValidating] = useState(false);
    const [addCardDetails, setAddCardDetails] = useState({ CardNumber: '', CVV: '' });
    const [addScanMode, setAddScanMode] = useState('manual');
    const [addScannerError, setAddScannerError] = useState('');
    const addScannerRef = useRef(null);
    const addScannerStarted = useRef(null);
    const ADD_SCANNER_ID = 'qr-reader-add-student';

    // Bulk Upload State
    const [showBulkModal, setShowBulkModal] = useState(false);
    const [bulkFile, setBulkFile] = useState(null);
    const [bulkUploading, setBulkUploading] = useState(false);
    const [bulkResults, setBulkResults] = useState(null);
    const bulkFileRef = useRef(null);

    // Edit User State
    const [showEditModal, setShowEditModal] = useState(false);
    const [editUserForm, setEditUserForm] = useState({ _id: '', name: '', email: '', phone: '', password: '' });
    const [editPwFocused, setEditPwFocused] = useState(false);

    const fetchUsers = async () => {
        try {
            const res = await api.get('/admin/users');
            setUsers(res.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useAutoRefresh(fetchUsers, 30000);

    useEffect(() => {
        // ✅ Filter only published courses
        api.get('/admin/courses')
            .then(res => {
                const publishedCourses = res.data.filter(c => c.isPublished === true);
                setCourses(publishedCourses);
            })
            .catch(console.error);

        // The organizations, for the filter dropdown. Silent on failure: the
        // dropdown simply does not render, and student management — which has
        // nothing to do with organizations — keeps working exactly as before.
        api.get('/organizations/admin/options')
            .then(res => setOrganizations(res.data.organizations || []))
            .catch(() => {});

    }, []);

    // Add student scanner effect
    useEffect(() => {
        if (showAddModal && addScanMode === 'camera') {
            startAddScanner();
        } else {
            stopAddScanner();
        }
        return () => stopAddScanner();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showAddModal, addScanMode]);

    const openUserModal = async (user) => {
        setSelectedUser(user);
        setStudentPassword(null);
        setPasswordCopied(false);
        passwordRequestFor.current = null;
        try {
            const res = await api.get(`/admin/users/${user._id}`);
            setUserDetails(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const closeUserModal = () => {
        setSelectedUser(null);
        setUserDetails(null);
        setSelectedAssignId('');
        setStudentPassword(null);
        passwordRequestFor.current = null;
    };

    const toggleStudentPassword = async () => {
        if (studentPassword) { setStudentPassword(null); passwordRequestFor.current = null; return; }
        const id = selectedUser._id;
        passwordRequestFor.current = id;
        setStudentPassword({ loading: true });
        let next;
        try {
            const res = await api.get(`/admin/users/${id}/password`);
            next = res.data.available ? { password: res.data.password } : { message: res.data.message };
        } catch (err) {
            next = { message: err.response?.data?.message || 'Could not load the password.' };
        }
        if (passwordRequestFor.current === id) setStudentPassword(next);
    };

    const copyStudentPassword = async () => {
        try {
            await navigator.clipboard.writeText(studentPassword.password);
            setPasswordCopied(true);
            setTimeout(() => setPasswordCopied(false), 1500);
        } catch {
            setAlertMessage('Could not copy. Select the password and copy it by hand.'); setShowAlert(true);
        }
    };

    /**
     * A student's own dashboard, in a new tab, signed in as them. The tab is
     * opened before the request so a popup blocker sees it come from the
     * click. What travels is a one-time code, not the sign-in: it lasts two
     * minutes and works once, and the student app trades it with the server
     * for the two-hour session (POST /api/auth/admin-access/exchange). It sits
     * in the URL fragment, which the browser never sends to any server, and
     * the student app takes it out of the address bar at once.
     */
    const openStudentDashboard = async (user) => {
        const tab = window.open('', '_blank');
        try {
            const { data } = await api.post(`/admin/users/${user._id}/dashboard-access`);
            const target = `${STUDENT_APP.replace(/\/$/, '')}/admin-access#code=${encodeURIComponent(data.code)}`;
            if (tab) tab.location.href = target;
            else window.location.assign(target);
        } catch (err) {
            if (tab) tab.close();
            setAlertType('error');
            setAlertMessage(err.response?.data?.message || 'Could not open this student\'s dashboard.');
            setShowAlert(true);
        }
    };
    // Not inside the mobile app: there the student side shares this app's storage, so it would
    // replace the phone owner's own sign-in with this account's.
    const dashboardAction = admin?.role === 'superadmin' && !isNative() ? openStudentDashboard : undefined;

    // Welcome bonus without an AI Passport (superadmins): confirm, credit, and the
    // student's open app shows "claimed" live.
    const [bonusFor, setBonusFor] = useState(null);
    const [bonusBusy, setBonusBusy] = useState(false);
    const giveBonus = async () => {
        if (!bonusFor || bonusBusy) return;
        setBonusBusy(true);
        try {
            const removing = !!bonusFor.bonusClaimed;
            const { data } = removing
                ? await api.delete(`/admin/users/${bonusFor._id}/welcome-bonus`)
                : await api.post(`/admin/users/${bonusFor._id}/welcome-bonus`);
            const amt = `₹${Number((removing ? data.amount : data.reward?.amount) || 0).toLocaleString('en-IN')}`;
            setAlertType('success');
            setAlertMessage(removing ? `${amt} removed from ${bonusFor.name}'s wallet — now not claimed.` : `${amt} added to ${bonusFor.name}'s wallet balance.`);
            setBonusFor(null);
            fetchUsers();
            window.dispatchEvent(new Event('admin-balance-requests-changed'));
        } catch (err) {
            setAlertType('error');
            setAlertMessage(err.response?.data?.message || (bonusFor.bonusClaimed ? 'The wallet balance could not be removed.' : 'The wallet balance could not be credited.'));
            setBonusFor(null);
            fetchUsers();
        } finally {
            setBonusBusy(false);
            setShowAlert(true);
        }
    };
    const bonusAction = admin?.role === 'superadmin' ? setBonusFor : undefined;

    const toggleStatus = async (user) => {
        const newStatus = user.status === 'active' ? 'blocked' : 'active';
        try {
            await api.put(`/admin/users/${user._id}/status`, { status: newStatus });
            fetchUsers();
            if (selectedUser && selectedUser._id === user._id) {
                setSelectedUser(prev => ({ ...prev, status: newStatus }));
            }
        } catch (err) {
            console.error(err);
        }
    };

    const assignContent = async () => {
        if (!selectedAssignId) {
            setAlertType('error');
            setAlertMessage('Please select a course');
            setShowAlert(true);
            return;
        }

        try {
            await api.post('/admin/enrollments', {
                userId: selectedUser._id,
                // Courses only: bundles were taken off every dashboard (2026-10-26).
                type: 'Course',
                courseId: selectedAssignId
            });

            setAlertType('success');
            setAlertMessage('Course assigned successfully');
            setShowAlert(true);

            openUserModal(selectedUser);

        } catch (err) {
            setAlertType('error');

            if (err.response?.status === 400) {
                setAlertMessage(err.response.data.message);
            } else {
                setAlertMessage('Assignment failed');
            }

            setShowAlert(true);
        }
    };

    // Add Student scanner helpers
    const startAddScanner = async () => {
        setAddScannerError('');
        try {
            const scanner = new Html5Qrcode(ADD_SCANNER_ID);
            addScannerRef.current = scanner;
            addScannerStarted.current = scanner.start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 220, height: 220 } },
                (decoded) => {
                    const value = decoded.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setAddQrCode(value);
                    stopAddScanner();
                    setAddScanMode('manual');
                },
                () => { }
            );
            await addScannerStarted.current;
        } catch {
            setAddScannerError('Camera access denied. Please enter the QR code manually.');
            setAddScanMode('manual');
        }
    };

    const stopAddScanner = () => {
        // Safely, and after the camera has finished starting (utils/qrReader).
        if (addScannerRef.current) {
            stopReader(addScannerRef.current, addScannerStarted.current);
            addScannerRef.current = null;
        }
    };

    const resetAddModal = () => {
        stopAddScanner();
        setAddQrCode('');
        setAddQrValidated(false);
        setAddCardDetails({ CardNumber: '', CVV: '' });
        setAddScanMode('manual');
        setAddScannerError('');
        setNewUser({ name: '', email: '', phone: '', password: '' });
        setShowAddModal(false);
    };

    const handleValidateAddQR = async () => {
        if (!addQrCode.trim()) {
            setAlertMessage('Please enter or scan a QR Code.'); setShowAlert(true); return;
        }
        setAddQrValidating(true);
        try {
            const res = await api.post('/auth/validate-qr', { qrCodeNumber: addQrCode.trim() });
            setAddCardDetails({ CardNumber: res.data.cardNumber, CVV: res.data.cvv });
            setAddQrValidated(true);
        } catch (err) {
            setAlertMessage(err.response?.data?.message || 'Invalid QR Code.');
            setShowAlert(true);
        } finally {
            setAddQrValidating(false);
        }
    };

    const handleAddUser = async (e) => {
        e.preventDefault();

        if (!addQrValidated) {
            setAlertMessage('Please validate the QR Code first.'); setShowAlert(true); return;
        }
        if (!newUser.email.toLowerCase().endsWith('@gmail.com')) {
            setAlertMessage('Only @gmail.com email addresses are allowed.'); setShowAlert(true); return;
        }

        try {
            const createdName = newUser.name;
            await api.post('/admin/users', {
                name: newUser.name,
                email: newUser.email,
                phone: newUser.phone,
                password: newUser.password,
                cardNumber: addCardDetails.CardNumber,
                cvv: addCardDetails.CVV,
                qrCodeNumber: addQrCode.trim()
            });
            resetAddModal();
            fetchUsers();
            setAlertType('success');
            setAlertMessage(`Student "${createdName}" added successfully!`);
            setShowAlert(true);
        } catch (err) {
            setAlertType('error');
            setAlertMessage(err.response?.data?.message || 'Failed to create user');
            setShowAlert(true);
        }
    };

    const downloadTemplate = () => {
        const ws = XLSX.utils.aoa_to_sheet([
            ['Name', 'Email', 'Phone', 'CardNumber', 'CVV', 'QRCodeNumber', 'Password'],
            ['John Doe', 'john@gmail.com', '+1234567890', '123456789012', '12345', 'QR123456', 'securepass1'],
            ['Jane Smith', 'jane@gmail.com', '+9876543210', '210987654321', '54321', 'QR654321', 'securepass2'],
        ]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Users');
        XLSX.writeFile(wb, 'bulk_users_template.xlsx');
    };

    const handleBulkUpload = async () => {
        if (!bulkFile) { setAlertMessage('Please select an Excel file first.'); setShowAlert(true); return; }
        const formData = new FormData();
        formData.append('file', bulkFile);
        setBulkUploading(true);
        setBulkResults(null);
        try {
            const res = await api.post('/admin/users/bulk', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setBulkResults(res.data.results);
            fetchUsers();
        } catch (err) {
            setAlertMessage(err.response?.data?.message || 'Bulk upload failed'); setShowAlert(true);
        } finally {
            setBulkUploading(false);
        }
    };

    const openEditModal = (user) => {
        setEditUserForm({
            _id: user._id,
            name: user.name || '',
            email: user.email || '',
            // Imported accounts held the phone as a number, which crashed the
            // form on open (phone.replace is not a function, 2026-10-28).
            phone: user.phone == null ? '' : String(user.phone),
            password: '', // Keep empty, only send if they want to change it
            // Rewards: money eligibility and leaderboard cohorts
            accountType: user.accountType || 'school_student',
            walletAccess: user.walletAccess || 'default',
            institution: user.institution || '',
            className: user.className || ''
        });
        setShowEditModal(true);
    };

    const handleEditUser = async (e) => {
        e.preventDefault();

        if (editUserForm.email && !/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(editUserForm.email)) {
            setAlertMessage('Only @gmail.com email addresses are allowed.'); setShowAlert(true); return;
        }

        if (!/^\+?[\d\s\-()]{7,15}$/.test(editUserForm.phone)) {
            setAlertMessage('Please enter a valid phone number.'); setShowAlert(true); return;
        }

        try {
            const dataToSubmit = { ...editUserForm };
            if (!dataToSubmit.password) {
                delete dataToSubmit.password;
            }

            await api.put(`/admin/users/${editUserForm._id}`, dataToSubmit);
            setShowEditModal(false);
            fetchUsers();
            if (selectedUser && selectedUser._id === editUserForm._id) {
                openUserModal(selectedUser);
            }
        } catch (err) {
            setAlertMessage(err.response?.data?.message || 'Failed to update user'); setShowAlert(true);
        }
    };

    const confirmRemoveEnrollment = (enrollment) => {
        setEnrollmentToDelete(enrollment);
        setShowDeleteModal(true);
    };

    const executeRemoveEnrollment = async () => {
        if (!enrollmentToDelete) return;
        try {
            await api.delete(`/admin/enrollments/${enrollmentToDelete._id}`);
            openUserModal(selectedUser);
            setShowDeleteModal(false);
            setEnrollmentToDelete(null);
        } catch (err) {
            console.error(err);
        }
    };

    const confirmResetProgress = (enrollment) => {
        setEnrollmentToReset(enrollment);
        setShowResetModal(true);
    };

    const executeResetProgress = async () => {
        if (!enrollmentToReset || !enrollmentToReset.courseId?._id) return;
        setResetLoading(true);
        try {
            await api.delete(`/admin/users/${selectedUser._id}/progress/${enrollmentToReset.courseId._id}`);
            setShowResetModal(false);
            setEnrollmentToReset(null);
        } catch {
            // 404 is fine — means no progress existed
            setShowResetModal(false);
            setEnrollmentToReset(null);
        } finally {
            setResetLoading(false);
        }
    };

    const openProgressModal = async (courseId) => {
        if (!selectedUser) return;
        setShowProgressModal(true);
        setProgressDetail(null);
        setProgressError('');
        setProgressMode('percentage');
        setProgressDetailLoading(true);
        try {
            const res = await api.get(`/admin/users/${selectedUser._id}/progress/${courseId}`);
            setProgressDetail(res.data);
            setProgressPercent(res.data.percentage ?? 0);
            setProgressLessons(
                res.data.modules.flatMap(m => m.lessons.filter(l => l.completed).map(l => l._id))
            );
        } catch (err) {
            setProgressError(err.response?.data?.message || 'Could not load this course\'s lessons.');
        } finally {
            setProgressDetailLoading(false);
        }
    };

    const closeProgressModal = () => {
        setShowProgressModal(false);
        setProgressDetail(null);
        setProgressError('');
    };

    const toggleProgressLesson = (lessonId) => {
        setProgressLessons(prev =>
            prev.includes(lessonId) ? prev.filter(id => id !== lessonId) : [...prev, lessonId]
        );
    };

    const toggleProgressModule = (module) => {
        const ids = module.lessons.map(l => l._id);
        const allDone = ids.every(id => progressLessons.includes(id));
        setProgressLessons(prev => allDone
            ? prev.filter(id => !ids.includes(id))
            : [...new Set([...prev, ...ids])]);
    };

    const saveProgress = async () => {
        if (!selectedUser || !progressDetail) return;
        setProgressSaving(true);
        setProgressError('');
        try {
            const body = progressMode === 'lessons'
                ? { completedLessons: progressLessons }
                : { percentage: Number(progressPercent) };
            const res = await api.put(`/admin/users/${selectedUser._id}/progress/${progressDetail.course._id}`, body);
            setAlertType('success');
            setAlertMessage(res.data?.message || 'Progress updated');
            setShowAlert(true);
            closeProgressModal();
            openUserModal(selectedUser);
        } catch (err) {
            setProgressError(err.response?.data?.message || 'Could not save progress.');
        } finally {
            setProgressSaving(false);
        }
    };

    const confirmDeleteUser = (user) => {
        setUserToDelete(user);
        setShowDeleteUserModal(true);
    };

    const executeDeleteUser = async () => {
        if (!userToDelete) return;
        try {
            await api.delete(`/admin/users/${userToDelete._id}`);
            setShowDeleteUserModal(false);
            setUserToDelete(null);
            if (selectedUser && selectedUser._id === userToDelete._id) {
                closeUserModal();
            }
            fetchUsers();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to delete user');
        }
    };

    const query = search.trim().toLowerCase();
    const filteredUsers = users.filter(user => {
        const matchesQuery = !query ||
            user.name?.toLowerCase().includes(query) ||
            user.email?.toLowerCase().includes(query) ||
            String(user.cardNumber ?? '').toLowerCase().includes(query) ||
            user.organization?.name?.toLowerCase().includes(query) ||
            user.organization?.orgCode?.toLowerCase().includes(query);

        // Filtered here rather than by refetching: this page already loads every
        // student, and the shared auto-refresh hook holds its first fetch
        // function for the life of the page, so a server-side filter would be
        // undone by the next 30-second tick.
        const matchesOrg = !orgFilter
            || (orgFilter === 'none' ? !user.organizationId : String(user.organizationId) === orgFilter);

        return matchesQuery && matchesOrg;
    });

    return (
        <div className="space-y-4 lg:space-y-6 animate-fade-in relative z-0 pb-10">
            {/* Title above the toolbar at every width: search, filter and three
                buttons need about 960px on their own, more than the content
                area has beside a title until well past a laptop screen. */}
            <div className="flex flex-col gap-4 bg-white p-4 sm:p-5 lg:p-6 rounded-2xl shadow-sm border border-slate-200">
                {/* Students who asked for the wallet balance (no AI Passport book): visible right here. */}
                {bonusAction && users.some((u) => u.bonusRequested && !u.bonusClaimed) && (() => {
                    const asked = users.filter((u) => u.bonusRequested && !u.bonusClaimed);
                    return (
                        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700"><Gift size={17} aria-hidden /></span>
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-slate-800">{asked.length} {asked.length === 1 ? 'student is' : 'students are'} asking for the wallet balance</p>
                                <p className="truncate text-xs text-slate-600">{asked.slice(0, 4).map((u) => u.name).join(', ')}{asked.length > 4 ? ` +${asked.length - 4} more` : ''} — no AI Passport book. Use the switch on their row, or review all requests.</p>
                            </div>
                            <button type="button" onClick={() => setSearch(asked.length === 1 ? (asked[0].email || asked[0].name || '') : '')} className={`min-h-[36px] rounded-lg px-3 text-xs font-bold text-amber-800 hover:bg-amber-100 ${asked.length === 1 ? '' : 'hidden'}`}>Show</button>
                            <Link to="/ai-passports" className="inline-flex min-h-[36px] items-center rounded-lg bg-amber-600 px-3 text-xs font-bold text-white shadow-sm hover:bg-amber-700">Review requests</Link>
                        </div>
                    );
                })()}
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">User Management</h1>
                    <p className="text-sm text-slate-500 mt-1">Manage platform students, roles, and course enrollments.</p>
                </div>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                    <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[16rem]">
                        <input
                            type="text"
                            placeholder="Search by name, email or card number..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 text-sm shadow-sm transition-all"
                        />
                        <UserSearch className="absolute left-3.5 top-3 text-slate-400" size={18} />
                    </div>
                    {organizations.length > 0 && (
                        <Select
                            value={orgFilter}
                            onChange={(e) => setOrgFilter(e.target.value)}
                            aria-label="Filter students by organization"
                            className="w-full sm:w-52 px-4 py-2.5 border border-slate-300 rounded-xl bg-white text-sm shadow-sm focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 transition-all"
                        >
                            <option value="">All Organizations</option>
                            <option value="none">No organization</option>
                            {organizations.map(org => (
                                <option key={org._id} value={org._id}>{org.name}</option>
                            ))}
                        </Select>
                    )}
                    {/* The buttons wrap as one group; on a phone, two up with
                        Add Student full width beneath. */}
                    <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
                    <button
                        onClick={downloadTemplate}
                        className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-5 py-2.5 rounded-xl font-semibold shadow-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                        <Download size={16} />
                        <span>Template</span>
                    </button>
                    <button
                        onClick={() => { setShowBulkModal(true); setBulkResults(null); setBulkFile(null); }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-bold shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                        <Upload size={16} />
                        <span>Bulk Create</span>
                    </button>
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="col-span-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                        <UserCheck size={18} />
                        <span>Add Student</span>
                    </button>
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                {loading ? (
                    <div className="p-8 text-center text-slate-500">Loading users...</div>
                ) : (
                    <>
                    {/* Tablet and up: the table. It scrolls sideways where it
                        must, with the actions pinned to the right edge so they
                        never fall off the end. */}
                    <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[960px]">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-sm tracking-wide text-slate-500 uppercase">
                                <th className="px-4 2xl:px-6 py-4 font-semibold">User Details</th>
                                <th className="px-4 2xl:px-6 py-4 font-semibold">Card Number</th>
                                <th className="px-4 2xl:px-6 py-4 font-semibold">Organization</th>
                                <th className="px-4 2xl:px-6 py-4 font-semibold whitespace-nowrap">Status</th>
                                {bonusAction && <th className="px-4 2xl:px-6 py-4 font-semibold whitespace-nowrap">Wallet balance <span className="block text-[10px] font-medium normal-case tracking-normal text-slate-400">Without passport</span></th>}
                                <th className="sticky right-0 bg-slate-50 px-4 2xl:px-6 py-4 font-semibold text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredUsers.map(user => (
                                <tr key={user._id} onClick={() => openUserModal(user)} className="group hover:bg-slate-50 transition-colors cursor-pointer">
                                    <td className="px-4 2xl:px-6 py-4">
                                        {/* Capped so one long name or email cannot push the
                                            actions off a laptop screen: the name wraps, the
                                            email is cut short with the full one on hover. */}
                                        <div className="max-w-[14rem]">
                                            <div className="font-medium text-slate-800 break-words">{user.name}</div>
                                            <div className="text-sm text-slate-500 truncate" title={user.email}>{user.email}</div>
                                        </div>
                                    </td>
                                    <td className="px-4 2xl:px-6 py-4 text-slate-600 font-mono text-sm whitespace-nowrap">{user.cardNumber}</td>
                                    <td className="px-4 2xl:px-6 py-4">
                                        {user.organization ? (
                                            <div className="max-w-[12rem]">
                                                <div className="text-sm font-medium text-slate-700 truncate" title={user.organization.name}>{user.organization.name}</div>
                                                <div className="font-mono text-xs text-slate-400">{user.organization.orgCode}</div>
                                            </div>
                                        ) : (
                                            <span className="text-sm text-slate-400">—</span>
                                        )}
                                    </td>
                                    <td className="px-4 2xl:px-6 py-4 whitespace-nowrap">
                                        <StatusBadge status={user.status} />
                                    </td>
                                    {bonusAction && (
                                        <td className="px-4 2xl:px-6 py-4 whitespace-nowrap">
                                            <WalletSwitch user={user} onToggle={bonusAction} />
                                        </td>
                                    )}
                                    <td className="sticky right-0 bg-white group-hover:bg-slate-50 transition-colors px-4 2xl:px-6 py-4 text-right whitespace-nowrap space-x-3" onClick={(e) => e.stopPropagation()}>
                                        <UserActions user={user} onManage={openUserModal} onEdit={openEditModal} onToggle={toggleStatus} onDelete={confirmDeleteUser} onOpenDashboard={dashboardAction} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>

                    {/* Phones: one card per student, same information and actions. */}
                    <ul className="divide-y divide-slate-100 md:hidden">
                        {filteredUsers.map(user => (
                            <li key={user._id} onClick={() => openUserModal(user)} className="p-4 cursor-pointer active:bg-slate-50">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-medium text-slate-800 break-words">{user.name}</p>
                                        <p className="text-sm text-slate-500 break-all">{user.email}</p>
                                    </div>
                                    <span className="shrink-0"><StatusBadge status={user.status} /></span>
                                </div>
                                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                                    {bonusAction && (
                                        <div className="col-span-2 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Wallet balance<span className="block normal-case tracking-normal font-medium">Without passport</span></dt>
                                            <dd><WalletSwitch user={user} onToggle={bonusAction} /></dd>
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Card Number</dt>
                                        <dd className="font-mono text-slate-600 break-all">{user.cardNumber || '—'}</dd>
                                    </div>
                                    <div className="min-w-0">
                                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Organization</dt>
                                        {user.organization ? (
                                            <dd>
                                                <span className="block truncate font-medium text-slate-700" title={user.organization.name}>{user.organization.name}</span>
                                                <span className="block font-mono text-xs text-slate-400">{user.organization.orgCode}</span>
                                            </dd>
                                        ) : (
                                            <dd className="text-slate-400">—</dd>
                                        )}
                                    </div>
                                </dl>
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2" onClick={(e) => e.stopPropagation()}>
                                    <UserActions user={user} onManage={openUserModal} onEdit={openEditModal} onToggle={toggleStatus} onDelete={confirmDeleteUser} onOpenDashboard={dashboardAction} />
                                </div>
                            </li>
                        ))}
                    </ul>
                    </>
                )}
            </div>

            {/* The popups go on <body>, as on Organizations. This page is its own
                layer (relative z-0), so inside it even the highest popup stayed under
                the app's top bar, which hid each popup's heading and close button
                on a phone. */}
            {createPortal(<>
            {/* User Management Modal */}
            {
                selectedUser && (
                    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:pt-15 animate-fade-in text-left overflow-y-auto">
                        {/* Scrolls inside itself, never taller than the screen
                            less the backdrop's padding. */}
                        <div className="relative sm:top-8 md:top-10 bg-white rounded-1xl shadow-xl border border-slate-200 w-full max-w-4xl flex flex-col max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100vh-8rem)] sm:mb-4">
                            <div className="flex justify-between items-center gap-3 p-4 sm:p-6 border-b border-slate-200 bg-slate-50">
                                <h2 className="min-w-0 text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
                                    <UserCheck size={24} className="shrink-0 text-indigo-600" />
                                    <span className="truncate" title={`${selectedUser.name}'s Profile`}>{selectedUser.name}'s Profile</span>
                                </h2>
                                <button
                                    onClick={closeUserModal}
                                    className="shrink-0 text-slate-400 hover:text-slate-600"
                                >
                                    ✕
                                </button>
                            </div>

                            {/* <div className="p-5 overflow-y-auto space-y-6"> */}
                            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 sm:space-y-8 flex-1 min-h-0 scrollbar-thin scrollbar-thumb-slate-300">
                                <div>
                                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">User Details</h3>
                                    {userDetails ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                            <div className="min-w-0">
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Email</p>
                                                <p className="font-medium text-slate-800 break-all">{userDetails.user.email}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Phone</p>
                                                <p className="font-medium text-slate-800">{userDetails.user.phone || 'N/A'}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Card Number</p>
                                                <p className="font-mono text-slate-800">{userDetails.user.cardNumber}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Serial Number</p>
                                                <p className="font-mono text-slate-800 break-all">{userDetails.user.serialNumber || 'N/A'}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Joined</p>
                                                <p className="font-medium text-slate-800">{new Date(userDetails.user.createdAt).toLocaleDateString()}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-400 font-semibold uppercase">
                                                    QR NUMBER
                                                </p>

                                                <p className="font-mono text-sm text-slate-800 mt-0.5 break-all">
                                                    {userDetails?.user?.qrNumber || "N/A"}
                                                </p>
                                            </div>
                                            <div className="sm:col-span-2 min-w-0">
                                                <p className="text-xs text-slate-400 font-semibold uppercase">Password</p>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                                                    {studentPassword?.message ? (
                                                        <p className="text-sm text-amber-700">{studentPassword.message}</p>
                                                    ) : (
                                                        <p className="font-mono text-slate-800 break-all">
                                                            {studentPassword?.loading ? 'Loading…' : studentPassword?.password ?? '••••••••'}
                                                        </p>
                                                    )}
                                                    <button type="button" onClick={toggleStudentPassword} disabled={studentPassword?.loading}
                                                        className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50">
                                                        {studentPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                                        {studentPassword ? 'Hide' : 'Show'}
                                                    </button>
                                                    {studentPassword?.password && (
                                                        <button type="button" onClick={copyStudentPassword}
                                                            className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-800">
                                                            <Copy size={15} />
                                                            {passwordCopied ? 'Copied' : 'Copy'}
                                                        </button>
                                                    )}
                                                    <button type="button" onClick={() => openEditModal(selectedUser)}
                                                        className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-800">
                                                        <Lock size={15} />
                                                        Change
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="animate-pulse h-24 bg-slate-100 rounded-xl"></div>
                                    )}
                                </div>

                                {/* Stacked full width on a phone, one row from sm up. */}
                                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">

                                    {/* COURSE SELECT */}
                                    <Select
                                        value={selectedAssignId}
                                        onChange={(e) => setSelectedAssignId(e.target.value)}
                                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white text-sm w-full sm:w-52 focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">Select</option>

                                        {courses.map(c => (
                                            <option key={c._id} value={c._id}>
                                                {c.title}
                                            </option>
                                        ))}
                                    </Select>

                                    {/* BUTTON */}
                                    <button
                                        onClick={assignContent}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap"
                                    >
                                        Assign
                                    </button>

                                </div>

                                {/* Devices: where they sign in, residential card, reset (services/deviceRoutes.js). */}
                                <StudentDevicesCard key={selectedUser._id} base={`/admin/users/${selectedUser._id}/devices`} />

                                <div>
                                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Current Active Enrollments</h3>
                                    {userDetails ? (
                                        userDetails.enrollments.length > 0 ? (
                                            <div className="grid gap-4 mt-2">
                                                {userDetails.enrollments.map(enr => (
                                                    <div key={enr._id} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 p-4 border border-slate-200 rounded-xl hover:border-indigo-300 transition-colors bg-white shadow-sm">
                                                        <div className="min-w-0 break-words">
                                                            <span className="text-xs font-bold px-2 py-1 bg-slate-100 rounded text-slate-600 mr-2">{enr.type.toUpperCase()}</span>
                                                            <span className="font-medium text-slate-800">
                                                                {enr.type === 'Course' ? (enr.courseId?.title || 'Untitled Course') : (enr.bundleId?.title || 'Untitled Bundle')}
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                            {enr.type === 'Course' && (
                                                                <button
                                                                    onClick={() => confirmResetProgress(enr)}
                                                                    className="text-amber-600 hover:bg-amber-50 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border border-transparent hover:border-amber-200"
                                                                >
                                                                    Reset Progress
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => confirmRemoveEnrollment(enr)}
                                                                className="text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border border-transparent hover:border-red-200"
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="text-slate-500 bg-slate-50 p-6 rounded-xl text-center border border-slate-200 italic">
                                                No active enrollments found for this user.
                                            </div>
                                        )
                                    ) : (
                                        <div className="animate-pulse flex space-x-4 p-4">
                                            <div className="flex-1 space-y-4 py-1">
                                                <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                                                <div className="space-y-2">
                                                    <div className="h-4 bg-slate-200 rounded"></div>
                                                    <div className="h-4 bg-slate-200 rounded w-5/6"></div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Progress Summary */}
                                <div>
                                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Course Progress Report</h3>
                                    {userDetails?.progressSummary && userDetails.progressSummary.length > 0 ? (
                                        <div className="space-y-3">
                                            {userDetails.progressSummary.map(prog => (
                                                <div key={prog.courseId} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                        <div className="min-w-0 flex-1">
                                                            <p className="font-semibold text-slate-800 text-sm truncate" title={prog.courseTitle}>{prog.courseTitle}</p>
                                                            {prog.via && prog.via !== 'Course' && (
                                                                <p className="text-[11px] text-slate-400 truncate" title={prog.via}>via {prog.via}</p>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${prog.percentage >= 100 ? 'bg-emerald-100 text-emerald-700' : prog.percentage > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-500'}`}>
                                                                {prog.percentage >= 100 ? '✓ Completed' : `${prog.percentage}%`}
                                                            </span>
                                                            <button
                                                                onClick={() => openProgressModal(prog.courseId)}
                                                                className="text-indigo-600 hover:bg-indigo-50 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors border border-indigo-200"
                                                            >
                                                                Set Progress
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <div className="w-full bg-slate-200 rounded-full h-2 mb-3 overflow-hidden">
                                                        <div
                                                            className={`h-2 rounded-full transition-all ${prog.percentage >= 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                                            style={{ width: `${prog.percentage}%` }}
                                                        />
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                                        <span>📗 {prog.completedLessons} lessons done</span>
                                                        <span>🏆 {prog.passedQuizzes} quizzes passed</span>
                                                        {prog.lastActivity && (
                                                            <span className="ml-auto">Last active: {new Date(prog.lastActivity).toLocaleDateString()}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center text-slate-400 bg-slate-50 border border-slate-200 rounded-xl p-6 italic text-sm">
                                            No progress data found. This student hasn&apos;t started any courses yet.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

            {/* Set Progress Modal */}
            {showProgressModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="p-5 border-b border-slate-100">
                            <h3 className="text-base font-bold text-slate-800">Set Course Progress</h3>
                            <p className="text-sm text-slate-500 mt-1 break-words">
                                <span className="font-semibold text-slate-700">{selectedUser?.name}</span>
                                {progressDetail && <> · <span className="font-semibold text-slate-700">{progressDetail.course.title}</span></>}
                            </p>
                        </div>

                        <div className="p-5 overflow-y-auto flex-1 space-y-4">
                            {progressDetailLoading && (
                                <div className="animate-pulse space-y-3">
                                    <div className="h-4 bg-slate-200 rounded w-1/2"></div>
                                    <div className="h-4 bg-slate-200 rounded"></div>
                                    <div className="h-4 bg-slate-200 rounded w-5/6"></div>
                                </div>
                            )}

                            {progressDetail && (
                                <>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                                        <span>Current: <b className="text-slate-700">{progressDetail.percentage}%</b></span>
                                        <span>📗 {progressDetail.completedCount}/{progressDetail.totalLessons} lessons</span>
                                        <span>🏆 {progressDetail.passedQuizzes} quizzes</span>
                                    </div>

                                    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm font-medium">
                                        <button
                                            onClick={() => setProgressMode('percentage')}
                                            className={`flex-1 px-3 py-2 ${progressMode === 'percentage' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                                        >
                                            By percentage
                                        </button>
                                        <button
                                            onClick={() => setProgressMode('lessons')}
                                            className={`flex-1 px-3 py-2 border-l border-slate-200 ${progressMode === 'lessons' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                                        >
                                            By lessons
                                        </button>
                                    </div>

                                    {progressMode === 'percentage' ? (
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-3">
                                                <input
                                                    type="range" min="0" max="100" step="1"
                                                    value={progressPercent}
                                                    onChange={e => setProgressPercent(Number(e.target.value))}
                                                    className="flex-1 accent-indigo-600"
                                                />
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        type="number" min="0" max="100"
                                                        value={progressPercent}
                                                        onChange={e => setProgressPercent(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                                                        className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right focus:ring-2 focus:ring-indigo-500 outline-none"
                                                    />
                                                    <span className="text-sm text-slate-500">%</span>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 flex-wrap">
                                                {[0, 25, 50, 75, 100].map(v => (
                                                    <button
                                                        key={v}
                                                        onClick={() => setProgressPercent(v)}
                                                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${progressPercent === v ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                                                    >
                                                        {v}%
                                                    </button>
                                                ))}
                                            </div>
                                            <p className="text-xs text-slate-500">
                                                The first {progressPercent === 100 ? progressDetail.totalLessons : Math.floor((progressPercent / 100) * progressDetail.totalLessons)} of {progressDetail.totalLessons} lessons will be marked complete, in course order.
                                                {progressPercent === 100 && ' This makes the student eligible for the certificate.'}
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <p className="text-xs text-slate-500">
                                                {progressLessons.length} of {progressDetail.totalLessons} lessons selected
                                                {' '}({progressDetail.totalLessons ? Math.min(100, Math.round((progressLessons.length / progressDetail.totalLessons) * 100)) : 0}%)
                                            </p>
                                            {progressDetail.modules.length === 0 && (
                                                <p className="text-sm text-slate-400 italic">This course has no modules yet.</p>
                                            )}
                                            {progressDetail.modules.map(module => {
                                                const ids = module.lessons.map(l => l._id);
                                                const doneCount = ids.filter(id => progressLessons.includes(id)).length;
                                                return (
                                                    <div key={module._id} className="border border-slate-200 rounded-lg overflow-hidden">
                                                        <label className="flex items-center gap-2 px-3 py-2 bg-slate-50 cursor-pointer">
                                                            <input
                                                                type="checkbox"
                                                                className="accent-indigo-600"
                                                                checked={ids.length > 0 && doneCount === ids.length}
                                                                ref={el => { if (el) el.indeterminate = doneCount > 0 && doneCount < ids.length; }}
                                                                onChange={() => toggleProgressModule(module)}
                                                                disabled={ids.length === 0}
                                                            />
                                                            <span className="text-sm font-semibold text-slate-700 flex-1 min-w-0 truncate" title={module.title}>{module.title}</span>
                                                            <span className="text-xs text-slate-400">{doneCount}/{ids.length}</span>
                                                        </label>
                                                        {module.lessons.length === 0 ? (
                                                            <p className="px-3 py-2 text-xs text-slate-400 italic">No published lessons.</p>
                                                        ) : module.lessons.map(lesson => (
                                                            <label key={lesson._id} className="flex items-center gap-2 px-3 py-1.5 border-t border-slate-100 cursor-pointer hover:bg-slate-50">
                                                                <input
                                                                    type="checkbox"
                                                                    className="accent-indigo-600 ml-4"
                                                                    checked={progressLessons.includes(lesson._id)}
                                                                    onChange={() => toggleProgressLesson(lesson._id)}
                                                                />
                                                                <span className="text-sm text-slate-700 flex-1 min-w-0 truncate" title={lesson.title}>{lesson.title}</span>
                                                                <span className="text-[10px] uppercase tracking-wide text-slate-400">{lesson.type}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}

                            {progressError && (
                                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{progressError}</p>
                            )}
                        </div>

                        <div className="flex flex-wrap justify-end gap-3 px-5 py-4 bg-slate-50 border-t border-slate-100">
                            <button
                                onClick={closeProgressModal}
                                className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={saveProgress}
                                disabled={progressSaving || !progressDetail}
                                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg transition-colors text-sm disabled:opacity-50"
                            >
                                {progressSaving ? 'Saving...' : 'Save Progress'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Reset Progress Confirm Dialog */}
            {showResetModal && enrollmentToReset && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100">
                            <h3 className="text-base font-bold text-slate-800">Reset Course Progress?</h3>
                            <p className="text-sm text-slate-500 mt-2 break-words">
                                This will wipe all progress for <span className="font-semibold text-slate-700">{enrollmentToReset.courseId?.title}</span> for{' '}
                                <span className="font-semibold text-slate-700">{selectedUser?.name}</span>. They will start the course from 0%.
                            </p>
                            <p className="text-xs text-amber-600 mt-2 font-semibold">This action cannot be undone.</p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-3 px-6 py-4 bg-slate-50">
                            <button
                                onClick={() => { setShowResetModal(false); setEnrollmentToReset(null); }}
                                className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={executeResetProgress}
                                disabled={resetLoading}
                                className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg transition-colors text-sm disabled:opacity-50"
                            >
                                {resetLoading ? 'Resetting...' : 'Reset Progress'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk Upload Modal */}
            {showBulkModal && (
                <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 sm:pt-50 animate-fade-in text-left overflow-y-auto"> {/* new changes; the deep top offset only from sm, a phone has no room for it */}
                    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
                        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 font-bold text-lg flex justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Upload size={20} className="text-emerald-600" />
                                <span>Bulk Create Students</span>
                            </div>
                            <button onClick={() => { setShowBulkModal(false); setBulkResults(null); setBulkFile(null); }} className="text-slate-400 hover:text-slate-600">✕</button>
                        </div>
                        <div className="p-4 sm:p-6 space-y-5">
                            {!bulkResults ? (
                                <>
                                    <p className="text-sm text-slate-600">
                                        Upload an Excel file (<code>.xlsx</code>) with columns: <strong>Name, Email, Phone, CardNumber, CVV, QRCodeNumber, Password</strong>.
                                        Download the template to get started.
                                    </p>
                                    <button
                                        onClick={downloadTemplate}
                                        className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 font-semibold text-sm transition-colors"
                                    >
                                        <Download size={16} /> Download Template
                                    </button>
                                    <div
                                        onClick={() => bulkFileRef.current?.click()}
                                        className="border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-8 text-center cursor-pointer transition-colors"
                                    >
                                        <Upload size={28} className="mx-auto mb-2 text-slate-400" />
                                        {bulkFile ? (
                                            <p className="text-sm font-semibold text-emerald-700 break-all">{bulkFile.name}</p>
                                        ) : (
                                            <p className="text-sm text-slate-500">Click to select an Excel file (.xlsx)</p>
                                        )}
                                        <input
                                            ref={bulkFileRef}
                                            type="file"
                                            accept=".xlsx, .xls"
                                            className="hidden"
                                            onChange={(e) => setBulkFile(e.target.files[0] || null)}
                                        />
                                    </div>
                                    <div className="flex flex-wrap justify-end gap-3 pt-2">
                                        <button
                                            onClick={() => { setShowBulkModal(false); setBulkFile(null); }}
                                            className="px-5 py-2.5 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleBulkUpload}
                                            disabled={bulkUploading || !bulkFile}
                                            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                                        >
                                            {bulkUploading ? 'Uploading...' : 'Upload & Create'}
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-4">
                                    <div className="flex gap-4">
                                        <div className="flex-1 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
                                            <p className="text-3xl font-bold text-emerald-600">{bulkResults.successCount}</p>
                                            <p className="text-sm text-emerald-700 font-semibold mt-1">Created</p>
                                        </div>
                                        <div className="flex-1 bg-red-50 border border-red-200 rounded-xl p-4 text-center">
                                            <p className="text-3xl font-bold text-red-600">{bulkResults.failedCount}</p>
                                            <p className="text-sm text-red-700 font-semibold mt-1">Failed</p>
                                        </div>
                                    </div>
                                    {bulkResults.errors.length > 0 && (
                                        <div>
                                            <p className="text-sm font-semibold text-slate-700 mb-2">Errors:</p>
                                            <div className="max-h-52 overflow-y-auto space-y-2">
                                                {bulkResults.errors.map((err, idx) => (
                                                    <div key={idx} className="bg-red-50 border border-red-200 rounded-lg px-4 py-2 text-sm break-words">
                                                        <span className="font-semibold text-red-700">Row {err.row} ({err.email}):</span>{' '}
                                                        <span className="text-red-600">{err.message}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex flex-wrap justify-end gap-3 pt-2">
                                        <button
                                            onClick={() => { setBulkResults(null); setBulkFile(null); }}
                                            className="px-5 py-2.5 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors"
                                        >
                                            Upload Another
                                        </button>
                                        <button
                                            onClick={() => { setShowBulkModal(false); setBulkResults(null); setBulkFile(null); }}
                                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg transition-colors"
                                        >
                                            Done
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Add New User Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 sm:pt-16 animate-fade-in text-left overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
                        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 font-bold text-lg flex justify-between gap-3">
                            <span>Add New Student</span>
                            <button onClick={resetAddModal} className="text-slate-400 hover:text-slate-600">✕</button>
                        </div>
                        <form onSubmit={handleAddUser} className="p-4 sm:p-6 space-y-4">

                            {/* QR Code Section */}
                            <div className="space-y-3">
                                <label className="block text-sm font-semibold text-slate-700">QR Code *</label>

                                {/* Scan mode toggle */}
                                <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                                    <button type="button" onClick={() => setAddScanMode('manual')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${addScanMode === 'manual' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>
                                        <Keyboard size={13} /> Manual
                                    </button>
                                    <button type="button" onClick={() => setAddScanMode('camera')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${addScanMode === 'camera' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>
                                        <Camera size={13} /> Scan Camera
                                    </button>
                                </div>

                                {/* Camera view */}
                                {addScanMode === 'camera' && (
                                    <div>
                                        <div id={ADD_SCANNER_ID} className="w-full rounded-xl overflow-hidden border border-slate-200" />
                                        {addScannerError && <p className="text-xs text-red-500 mt-1">{addScannerError}</p>}
                                        <p className="text-xs text-slate-400 text-center mt-1">Point camera at the QR code on the card</p>
                                    </div>
                                )}

                                {/* Manual input */}
                                {addScanMode === 'manual' && (
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            maxLength={11}
                                            placeholder="Enter QR Code"
                                            value={addQrCode}
                                            onChange={e => { setAddQrCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setAddQrValidated(false); }}
                                            className="flex-1 min-w-0 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono text-sm"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleValidateAddQR}
                                            disabled={addQrValidating || !addQrCode.trim()}
                                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-lg disabled:opacity-50 transition-all whitespace-nowrap"
                                        >
                                            {addQrValidating ? '...' : 'Validate'}
                                        </button>
                                    </div>
                                )}

                                {/* Validated card info */}
                                {addQrValidated && (
                                    <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                                        <Lock size={13} className="text-emerald-600 flex-shrink-0" />
                                        <div>
                                            <p className="text-xs font-semibold text-emerald-700">QR Code Valid ✓</p>
                                            <p className="text-xs font-mono text-emerald-800 break-all">Card: {addCardDetails.CardNumber}</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Personal details — shown after QR validated */}
                            {addQrValidated && (
                                <>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name *</label>
                                        <input type="text" required placeholder="Enter full name"
                                            value={newUser.name}
                                            onChange={e => setNewUser({ ...newUser, name: e.target.value.replace(/[^A-Za-z\s]/g, '') })}
                                            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Email *</label>
                                        <input type="email" placeholder="Enter Email" required value={newUser.email}
                                            onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                        <p className="mt-1 text-xs text-slate-400">Only @gmail.com addresses accepted.</p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Phone Number *</label>
                                        <div className="flex gap-2">
                                            <Select
                                                value={newUser.phoneCode || '+91'}
                                                onChange={e => setNewUser({ ...newUser, phoneCode: e.target.value })}
                                                className="shrink-0 px-2 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white text-sm w-24"
                                            >
                                                <option value="+91">🇮🇳 +91</option>
                                                <option value="+1">🇺🇸 +1</option>
                                                <option value="+44">🇬🇧 +44</option>
                                                <option value="+971">🇦🇪 +971</option>
                                                <option value="+61">🇦🇺 +61</option>
                                                <option value="+65">🇸🇬 +65</option>
                                                <option value="+60">🇲🇾 +60</option>
                                            </Select>
                                            <input type="tel" required placeholder="Phone number"
                                                value={newUser.phone}
                                                onChange={e => setNewUser({ ...newUser, phone: e.target.value.replace(/\D/g, '') })} pattern="\d{10}" maxLength={10}
                                                className="flex-1 min-w-0 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Password *</label>
                                        <input type="text" required placeholder="Set a password"
                                            value={newUser.password}
                                            onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                        <PasswordStrengthChecker password={newUser.password} focused={!!newUser.password} />
                                    </div>
                                </>
                            )}

                            <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={resetAddModal} className="px-5 py-2.5 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                                <button type="submit" disabled={!addQrValidated} className="px-5 py-2.5 bg-indigo-600 text-white font-medium hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-40">
                                    Create Student
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit User Modal */}
            {
                showEditModal && (
                    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 sm:pt-25 animate-fade-in text-left overflow-y-auto"> {/* new changes */}
                        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
                            <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 font-bold text-lg flex justify-between gap-3">
                                <span>Edit Student Profile</span>
                                <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
                            </div>
                            <form onSubmit={handleEditUser} className="p-4 sm:p-6 space-y-4">
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name</label>
                                    <input type="text" required placeholder="Enter full name" value={editUserForm.name} onChange={(e) => { const value = e.target.value.replace(/[^A-Za-z\s]/g, ''); setEditUserForm({ ...editUserForm, name: value }); }} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
                                    <input type="email" required value={editUserForm.email} onChange={e => setEditUserForm({ ...editUserForm, email: e.target.value })} className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">Phone Number *</label>
                                    <div className="flex gap-2">
                                        <Select
                                            value={editUserForm.phoneCode || '+91'}
                                            onChange={e => setEditUserForm({ ...editUserForm, phoneCode: e.target.value })}
                                            className="shrink-0 px-2 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white text-sm w-24"
                                        >
                                            <option value="+91">🇮🇳 +91</option>
                                            <option value="+1">🇺🇸 +1</option>
                                            <option value="+44">🇬🇧 +44</option>
                                            <option value="+971">🇦🇪 +971</option>
                                            <option value="+61">🇦🇺 +61</option>
                                            <option value="+65">🇸🇬 +65</option>
                                            <option value="+60">🇲🇾 +60</option>
                                        </Select>
                                        <input
                                            type="tel"
                                            required
                                            placeholder="Phone number"
                                            value={String(editUserForm.phone ?? '').replace(/^\+\d+\s?/, '')}
                                            onChange={(e) => {
                                                const digits = e.target.value.replace(/\D/g, '');
                                                setEditUserForm({ ...editUserForm, phone: digits });
                                            }}
                                            className="flex-1 min-w-0 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                                        />
                                    </div>
                                </div>
                                {/* One column on a phone: two would leave each dropdown too narrow to read. */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                                    <div className="sm:col-span-2 text-[11px] font-black uppercase tracking-wider text-slate-400 pt-2">Rewards &amp; wallet</div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Account type</label>
                                        <Select value={editUserForm.accountType || 'school_student'} onChange={e => setEditUserForm({ ...editUserForm, accountType: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white text-sm">
                                            <option value="school_student">School student</option>
                                            <option value="college_student">College student</option>
                                            <option value="adult">Adult</option>
                                            <option value="professional">Professional</option>
                                            <option value="instructor">Instructor</option>
                                        </Select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Cash rewards</label>
                                        <Select value={editUserForm.walletAccess || 'default'} onChange={e => setEditUserForm({ ...editUserForm, walletAccess: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white text-sm">
                                            <option value="default">By account type (default)</option>
                                            <option value="enabled">Always enabled</option>
                                            <option value="disabled">Always disabled</option>
                                        </Select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Institution</label>
                                        <input type="text" placeholder="e.g. ABC College" value={editUserForm.institution || ''} onChange={e => setEditUserForm({ ...editUserForm, institution: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Class / batch</label>
                                        <input type="text" placeholder="e.g. BCA 2nd year" value={editUserForm.className || ''} onChange={e => setEditUserForm({ ...editUserForm, className: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1">New Password (Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="Leave empty to keep current"
                                        value={editUserForm.password}
                                        onFocus={() => setEditPwFocused(true)}
                                        onBlur={() => setEditPwFocused(false)}
                                        onChange={e => setEditUserForm({ ...editUserForm, password: e.target.value })}
                                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                                    />
                                    <PasswordStrengthChecker password={editUserForm.password} focused={editPwFocused} />
                                </div>
                                <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowEditModal(false)} className="px-5 py-2.5 text-slate-600 font-medium hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                                    <button type="submit" className="px-5 py-2.5 bg-indigo-600 text-white font-medium hover:bg-indigo-700 rounded-lg transition-colors">Save Changes</button>
                                </div>
                            </form >
                        </div >
                    </div >
                )
            }
            {
                showAlert && (
                    <div className="fixed inset-0 backdrop-blur-md bg-white/20 flex items-center justify-center p-4 z-[100]">
                        <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 text-center">

                            {/* ✅ Dynamic Title */}
                            <h2 className={`text-lg font-bold mb-3 ${alertType === 'success' ? 'text-green-600' : 'text-red-600'
                                }`}>
                                {alertType === 'success' ? 'Success' : 'Error'}
                            </h2>

                            {/* ✅ Message */}
                            <p className="text-sm text-slate-600 mb-5 break-words">
                                {alertMessage}
                            </p>

                            {/* ✅ Button */}
                            <button
                                onClick={() => setShowAlert(false)}
                                className={`px-5 py-2 rounded-lg text-white ${alertType === 'success'
                                    ? 'bg-green-600 hover:bg-green-700'
                                    : 'bg-indigo-600 hover:bg-indigo-700'
                                    }`}
                            >
                                OK
                            </button>

                        </div>
                    </div>
                )
            }

            {/* Delete Enrollment Confirmation Modal */}
            <DeleteConfirmModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={executeRemoveEnrollment}
                title="Revoke Access"
                message={`Are you sure you want to revoke this student's access to the selected ${enrollmentToDelete?.type?.toLowerCase() || 'course'}?`}
                itemName={enrollmentToDelete?.type === 'Course' ? enrollmentToDelete?.courseId?.title : enrollmentToDelete?.bundleId?.title}
            />

            {/* Delete User Confirmation Modal */}
            <DeleteConfirmModal
                isOpen={showDeleteUserModal}
                onClose={() => setShowDeleteUserModal(false)}
                onConfirm={executeDeleteUser}
                title="Delete Student"
                message="Are you sure you want to permanently delete this student? This will remove all their data, clear their enrollments, and free up their card for reuse."
                itemName={userToDelete?.name}
            />

            {/* Give the welcome bonus (no AI Passport) */}
            {bonusFor && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !bonusBusy) setBonusFor(null); }}
                    onKeyDown={(e) => { if (e.key === 'Escape' && !bonusBusy) setBonusFor(null); }}>
                    <div role="dialog" aria-modal="true" aria-labelledby="bonus-title" className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
                        {bonusFor.bonusClaimed ? (
                            <div className="bg-gradient-to-br from-rose-50 via-white to-white px-6 pt-6 pb-4">
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700"><Gift size={22} aria-hidden /></span>
                                <h2 id="bonus-title" className="mt-4 text-lg font-black text-slate-900">Remove wallet balance?</h2>
                                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                                    Takes the claimed starting balance back out of <span className="font-bold text-slate-800">{bonusFor.name}</span>'s wallet. It can be added again later. If they have spent some of it, whatever is left is taken back.
                                </p>
                            </div>
                        ) : (
                            <div className="bg-gradient-to-br from-amber-50 via-white to-emerald-50 px-6 pt-6 pb-4">
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><Gift size={22} aria-hidden /></span>
                                <h2 id="bonus-title" className="mt-4 text-lg font-black text-slate-900">Add wallet balance?</h2>
                                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                                    Adds the starting balance (Rewards → Reward rules) to <span className="font-bold text-slate-800">{bonusFor.name}</span>'s wallet without an AI Passport. They see it on their screen right away.
                                </p>
                                {bonusFor.bonusRequested && <p className="mt-2 text-xs font-semibold text-amber-700">This student asked for it — their request will be marked approved.</p>}
                            </div>
                        )}
                        <div className="flex justify-end gap-2 px-6 py-4">
                            <button type="button" onClick={() => setBonusFor(null)} disabled={bonusBusy} className="min-h-[40px] rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
                            <button type="button" autoFocus onClick={giveBonus} disabled={bonusBusy} className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm disabled:opacity-60 ${bonusFor.bonusClaimed ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                                {bonusBusy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Gift size={15} aria-hidden />} {bonusFor.bonusClaimed ? (bonusBusy ? 'Removing…' : 'Remove balance') : (bonusBusy ? 'Adding…' : 'Add balance')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            </>, document.body)}
        </div >
    );
};

export default Users;
