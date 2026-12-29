/**
 * @description Admin authentication context: login, logout, 2FA, and routing a
 *              platform administrator or an organization administrator to their own panel
 */
/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useState, useContext, useEffect } from 'react';
import api from '../utils/api';
import { useNavigate } from 'react-router-dom';
import { endOrdersSession, forgetPanel } from '../utils/site';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

/**
 * Where a signed-in administrator belongs.
 *
 * One sign-in form now serves two panels, so the landing page depends on who
 * just signed in. An organization administrator sent to '/' would be bounced
 * straight back out by the platform route guard, which reads as a flicker.
 */
const homeFor = (adminData) => (adminData?.role === 'orgadmin' ? '/organization' : '/');

/** The page a signed-out administrator was sent away from, used once. */
const afterLogin = (adminData) => {
    let back = '';
    try { back = sessionStorage.getItem('afterLogin') || ''; sessionStorage.removeItem('afterLogin'); } catch { /* storage unavailable */ }
    return back && back.startsWith('/') && adminData?.role !== 'orgadmin' ? back : homeFor(adminData);
};

export const AuthProvider = ({ children }) => {
    // The stored session is available synchronously, so seed it at first render
    // rather than correcting it from an effect (which caused a null-admin flash).
    const [admin, setAdmin] = useState(() => {
        const token = localStorage.getItem('adminToken');
        const adminData = localStorage.getItem('adminData');
        if (token && adminData) {
            try {
                return JSON.parse(adminData);
            } catch {
                console.error('Failed to parse admin data');
            }
        }
        return null;
    });
    // No async bootstrap phase remains; kept in the context shape for consumers.
    const loading = false;
    const navigate = useNavigate();

    /*
     * One browser, one signed-in administrator. The login is kept in
     * localStorage, which every tab shares, but each tab reads who is signed
     * in once, when it opens. So after an organization admin signed in in a
     * second tab, a platform tab kept showing the platform panel while its
     * requests went out with the organization's login, and every page said
     * "Organization administrators cannot access platform administration".
     * Now, the moment the saved login changes in another tab, this tab
     * reloads and shows the panel of the account it is really using. Two
     * accounts side by side need two browsers, or a private window.
     */
    useEffect(() => {
        const onStorage = (e) => {
            // e.key is null when storage was cleared altogether.
            if (e.key !== null && e.key !== 'adminToken') return;
            if (e.key === 'adminToken' && e.oldValue === e.newValue) return;
            window.location.reload();
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

   const login = async (email, password) => {
    try {
        const res = await api.post('/auth/admin/login', { email, password });

        if (res.data.requires2FA) {
            return { requires2FA: true, adminId: res.data.adminId };
        }

        const { token, ...adminData } = res.data;

        // Clear any stale session from a different org before storing new one
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminData');

        localStorage.setItem('adminToken', token);
        localStorage.setItem('adminData', JSON.stringify(adminData));

        forgetPanel();   // a fresh sign-in is asked which panel it wants (components/PanelChooser.jsx)
        setAdmin(adminData);
        navigate(afterLogin(adminData));

        return { success: true };
    } catch (err) {
        return { success: false, error: err.response?.data?.message || 'Login failed' };
    }
};

    const verify2FA = async (adminId, token) => {
    try {
        const res = await api.post('/auth/admin/verify-2fa', { adminId, token });

        const { token: jwtToken, ...adminData } = res.data;

        localStorage.setItem('adminToken', jwtToken);
        localStorage.setItem('adminData', JSON.stringify(adminData));

        forgetPanel();   // a fresh sign-in is asked which panel it wants (components/PanelChooser.jsx)
        setAdmin(adminData);
        navigate(afterLogin(adminData));

        return { success: true };
    } catch (err) {
        return { success: false, error: err.response?.data?.message || 'Verification failed' };
    }
};

    const logout = () => {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminData');
        endOrdersSession();
        forgetPanel();
        setAdmin(null);
        navigate('/login');
    };

    return (
        <AuthContext.Provider value={{ admin, loading, login, verify2FA, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
