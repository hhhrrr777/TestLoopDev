import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { NAV_ITEMS } from '../../config/navigation';
import { useAppContext } from '../../state/appContext';

export function NavTabs() {
  const { range } = useAppContext();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const mock = searchParams.get('mock');
  const params = new URLSearchParams();
  params.set('range', range);
  if (mock) params.set('mock', mock);
  const search = params.toString();
  return (
    <nav className="nav-tabs" aria-label="页面导航">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.path}
          to={{ pathname: item.path, search: `?${search}` }}
          className={({ isActive }) => `nav-tab${isActive || location.pathname === item.path ? ' is-active' : ''}`}
          aria-current={location.pathname === item.path ? 'page' : undefined}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
