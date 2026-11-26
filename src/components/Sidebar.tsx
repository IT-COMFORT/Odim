import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { colors } from '../colors';
import { useAuth } from '../context/AuthContext';
import './Sidebar.css';
import logoImg from '../assets/logo.svg';
import {
  HiOutlineChatBubbleLeftRight,
  HiOutlineInboxArrowDown,
  HiOutlineChatBubbleOvalLeftEllipsis,
  HiOutlinePhone,
  HiOutlineLink,
  HiOutlineArrowTrendingUp,
  HiOutlineViewColumns,
  HiOutlineUsers,
  HiOutlineQueueList,
  HiOutlineCalendar,
  HiOutlineClipboardDocumentList,
  HiOutlineArchiveBox,
  HiOutlineSquares2X2,
  HiOutlineDocumentText,
  HiOutlineAdjustmentsHorizontal,
  HiOutlineShieldCheck,
  HiOutlineUserGroup,
  HiOutlineGlobeAlt,
  HiOutlineChartBar,
  HiOutlineCpuChip,
  HiOutlineClock,
  HiOutlineSignal,
  HiOutlineUserCircle,
  HiOutlineQuestionMarkCircle,
  HiOutlineArrowLeftStartOnRectangle,
  HiOutlineChevronDown,
  HiOutlineChevronLeft,
} from 'react-icons/hi2';

interface SubMenuItem {
  label: string;
  path: string;
  permKey?: string;
  icon?: React.ReactNode;
}

interface MenuItem {
  label: string;
  icon: React.ReactNode;
  path?: string;
  permKey?: string;
  submenu?: SubMenuItem[];
}

interface MenuSection {
  title?: string;
  items: MenuItem[];
}

const rawMenuSections: MenuSection[] = [
  {
    items: [
      {
        label: 'Aloqa',
        icon: <HiOutlineChatBubbleLeftRight size={19} />,
        submenu: [
          { label: 'Yagona inbox', path: '/chat/inbox', permKey: 'chat', icon: <HiOutlineInboxArrowDown size={17} /> },
          { label: 'Foydalanuvchilar chati', path: '/chat/staff', permKey: 'chat', icon: <HiOutlineChatBubbleOvalLeftEllipsis size={17} /> },
          { label: 'Call center', path: '/call-center', permKey: 'call_center', icon: <HiOutlinePhone size={17} /> },
          { label: 'Integratsiyalar (TG, Insta, FB)', path: '/settings/integrations', permKey: 'chat', icon: <HiOutlineLink size={17} /> },
        ],
      },
      {
        label: 'Savdo',
        icon: <HiOutlineArrowTrendingUp size={19} />,
        submenu: [
          { label: 'Bitimlar', path: '/', permKey: 'deals', icon: <HiOutlineViewColumns size={17} /> },
          { label: 'Mijozlar bazasi', path: '/clients', permKey: 'clients', icon: <HiOutlineUsers size={17} /> },
        ],
      },
      {
        label: 'Ish rejasi',
        icon: <HiOutlineQueueList size={19} />,
        submenu: [
          { label: 'Kalendar', path: '/calendar', permKey: 'calendar', icon: <HiOutlineCalendar size={17} /> },
          { label: 'Vazifalar', path: '/tasks', permKey: 'tasks', icon: <HiOutlineClipboardDocumentList size={17} /> },
        ],
      },
      {
        label: 'Ombor',
        icon: <HiOutlineArchiveBox size={19} />,
        submenu: [
          { label: 'Katalog', path: '/catalog', permKey: 'catalog', icon: <HiOutlineSquares2X2 size={17} /> },
          { label: 'Hujjatlar generatori', path: '/document-generator', permKey: 'catalog', icon: <HiOutlineDocumentText size={17} /> },
        ],
      },
      {
        label: 'Sozlamalar',
        icon: <HiOutlineAdjustmentsHorizontal size={19} />,
        submenu: [
          { label: 'Rollar va Ruxsatlar', path: '/settings/roles', permKey: 'roles', icon: <HiOutlineShieldCheck size={17} /> },
          { label: 'Xodimlar', path: '/settings/staff', permKey: 'staff', icon: <HiOutlineUserGroup size={17} /> },
          { label: 'Integratsiyalar (TG, Insta, FB)', path: '/settings/integrations', permKey: 'constructor', icon: <HiOutlineGlobeAlt size={17} /> },
          { label: 'Analitika', path: '/settings/analytics', permKey: 'analytics', icon: <HiOutlineChartBar size={17} /> },
          { label: 'Tizim konstruktori', path: '/settings/system-constructor', permKey: 'constructor', icon: <HiOutlineCpuChip size={17} /> },
          { label: 'Kanban vaqtlari (SLA)', path: '/settings/kanban-sla', permKey: 'deals', icon: <HiOutlineClock size={17} /> },
          { label: 'Xodimlar Auditi & Sotuv Vaqtlari', path: '/settings/audit', permKey: 'roles', icon: <HiOutlineSignal size={17} /> },
        ],
      },
    ],
  },
];

const bottomItems = [
  { label: 'Mening Profilim', icon: <HiOutlineUserCircle size={19} />, path: '/profile' },
  { label: 'Yordam', icon: <HiOutlineQuestionMarkCircle size={19} />, path: '/help' },
];

interface SidebarProps {
  mobileOpen?: boolean;
  setMobileOpen?: (open: boolean) => void;
}

export default function Sidebar({ mobileOpen, setMobileOpen }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission, isSuperAdmin } = useAuth();
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    'Aloqa-0': true,
    'Savdo-0': true,
    'Ish rejasi-0': true,
    'Ombor-0': true,
    'Sozlamalar-0': true,
  });
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 && window.innerWidth <= 1180 : false
  );
  const manualToggleRef = useRef<boolean | null>(null);

  // Collapsed mode: label shown to the right of the hovered icon.
  // Rendered in a portal because the nav clips overflow and the sidebar's backdrop-filter traps fixed children.
  const [tip, setTip] = useState<{ label: string; top: number; left: number } | null>(null);
  const tipProps = (label: string) =>
    collapsed
      ? {
          'aria-label': label,
          onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
            const r = e.currentTarget.getBoundingClientRect();
            setTip({ label, top: r.top + r.height / 2, left: r.right + 12 });
          },
          onMouseLeave: () => setTip(null),
          onFocus: (e: React.FocusEvent<HTMLElement>) => {
            const r = e.currentTarget.getBoundingClientRect();
            setTip({ label, top: r.top + r.height / 2, left: r.right + 12 });
          },
          onBlur: () => setTip(null),
        }
      : {};

  useEffect(() => {
    if (!collapsed) setTip(null);
  }, [collapsed]);

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      if (w <= 768) return;
      if (w <= 1180) {
        if (manualToggleRef.current === null) setCollapsed(true);
      } else {
        if (manualToggleRef.current === null) setCollapsed(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Filter items dynamically according to active role's permissions
  const menuSections = rawMenuSections.map(section => ({
    ...section,
    items: section.items.map(item => {
      if (item.submenu) {
        const allowedSubmenu = item.submenu.filter(sub => {
          if (!isSuperAdmin && (sub.path.includes('/settings/roles') || sub.path.includes('/settings/staff') || sub.path.includes('/settings/system-constructor'))) {
            return false;
          }
          return !sub.permKey || hasPermission(sub.permKey, 'view');
        });
        return { ...item, submenu: allowedSubmenu };
      }
      return item;
    }).filter(item => {
      if (item.submenu) return item.submenu.length > 0;
      return !item.permKey || hasPermission(item.permKey, 'view');
    })
  }));

  const toggleMenu = (key: string) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleNavigate = (path?: string) => {
    if (path) {
      if (setMobileOpen) setMobileOpen(false);
      navigate(path);
    }
  };

  return (
    <aside
      className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}
      style={{
        width: collapsed ? colors.sidebarCollapsedWidth : colors.sidebarWidth,
      }}
    >

      <div className={`sidebar-header ${collapsed ? 'collapsed' : ''}`}>
        <div className="logo-container">
          <img
            src={logoImg}
            alt="Odim"
            className={`logo-img ${collapsed ? 'collapsed-logo' : ''}`}
          />
        </div>
        <button
          onClick={() => {
            setCollapsed(prev => {
              const next = !prev;
              manualToggleRef.current = next;
              return next;
            });
          }}
          className={`toggle-btn ${collapsed ? 'collapsed' : ''}`}
          aria-label="Toggle sidebar"
        >
          <HiOutlineChevronLeft size={14} />
        </button>
      </div>

      <nav className="sidebar-nav">
        {menuSections.map((section, sIdx) => (
          <div key={sIdx} className="menu-section">
            {section.items.map((item, iIdx) => {
              const menuKey = `${item.label}-${sIdx}`;
              const isOpen = openMenus[menuKey] ?? false;
              const hasSubmenu = !!item.submenu;

              const isSubmenuActive = hasSubmenu && item.submenu?.some(sub => location.pathname === sub.path);
              const isActive = location.pathname === item.path || isSubmenuActive;
              const showSubmenu = hasSubmenu && (collapsed || isOpen);

              return (
                <div key={iIdx}>
                  {collapsed && hasSubmenu ? (
                    iIdx > 0 && <div className="collapsed-group-divider" aria-hidden="true" />
                  ) : (
                  <button
                    onClick={() => {
                      if (hasSubmenu) {
                        toggleMenu(menuKey);
                      } else {
                        handleNavigate(item.path);
                      }
                    }}
                    className={`menu-item ${isActive ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
                  >
                    <span className="menu-item-icon">{item.icon}</span>
                    {!collapsed && (
                      <>
                        <span className="menu-item-text">{item.label}</span>
                        {hasSubmenu && (
                          <span className={`submenu-toggle-icon ${isOpen ? 'open' : ''}`}>
                            <HiOutlineChevronDown size={14} />
                          </span>
                        )}
                      </>
                    )}
                  </button>
                  )}

                  {showSubmenu && (
                    <div className={`submenu ${collapsed ? 'collapsed' : ''}`}>
                      {item.submenu!.map((sub, subIdx) => (
                        <button
                          key={subIdx}
                          onClick={() => handleNavigate(sub.path)}
                          className={`submenu-item ${location.pathname === sub.path ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
                          {...tipProps(sub.label)}
                        >
                          {sub.icon && <span className="submenu-item-icon">{sub.icon}</span>}
                          {!collapsed ? (
                            <span className="submenu-item-label">{sub.label}</span>
                          ) : (
                            !sub.icon && sub.label.slice(0, 2)
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={`sidebar-footer-container ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-footer">
          {bottomItems.map((item, idx) => (
            <button
              key={idx}
              onClick={() => handleNavigate(item.path)}
              className={`footer-item ${location.pathname === item.path ? 'active' : ''} ${collapsed ? 'collapsed' : ''}`}
              {...tipProps(item.label)}
            >
              <span className="menu-item-icon">{item.icon}</span>
              {!collapsed && <span className='menu-item-text'>{item.label}</span>}
            </button>
          ))}
          {collapsed && (
            <button className="footer-item collapsed exit-collapsed" onClick={() => navigate('/login')} {...tipProps('Chiqish')}>
              <span className="menu-item-icon">
                <HiOutlineArrowLeftStartOnRectangle size={19} />
              </span>
            </button>
          )}
        </div>
        {!collapsed && (
          <button className="exit-item" onClick={() => navigate('/login')}>
            <span className="menu-item-icon">
              <HiOutlineArrowLeftStartOnRectangle size={19} />
            </span>
            <span>Chiqish</span>
          </button>
        )}
      </div>

      {collapsed && tip && createPortal(
        <div className="sidebar-hover-tip" style={{ top: tip.top, left: tip.left }} role="tooltip">
          {tip.label}
        </div>,
        document.body
      )}
    </aside>
  );
}
