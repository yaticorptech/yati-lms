/**
 * @description The one admin's two pages, as a switch in the top bar: Platform Admin (this panel) and Order
 *              Details (the Yaticorp X3 orders, pages/Orders.jsx). On the combined website and for a super admin
 *              only (utils/site.js); everywhere else it renders nothing.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, PackageSearch } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ORDERS_PATH, hasBothPanels } from '../utils/site';

const TABS = [
    { key: 'platform', to: '/', label: 'Platform Admin', short: 'Platform', icon: LayoutDashboard, on: 'bg-white text-petrol-700 shadow-sm ring-1 ring-slate-200' },
    { key: 'orders', to: ORDERS_PATH, label: 'Order Management', short: 'Orders', icon: PackageSearch, on: 'bg-slate-900 text-brass-500 shadow-sm' },
];

const PanelTabs = ({ current }) => {
    const { admin } = useAuth();
    if (!hasBothPanels(admin)) return null;
    return (
        <nav aria-label="Admin pages" className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1">
            {TABS.map(({ key, to, label, short, icon: Icon, on }) => (
                <Link
                    key={key} to={to} aria-current={current === key ? 'page' : undefined} aria-label={label} title={label}
                    className={`flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-petrol-500 sm:px-3 ${current === key ? on : 'text-slate-500 hover:bg-white/70 hover:text-slate-800'}`}
                >
                    <Icon size={16} />
                    <span className="hidden md:inline">{label}</span>
                    <span className="hidden sm:inline md:hidden">{short}</span>
                </Link>
            ))}
        </nav>
    );
};

export default PanelTabs;
