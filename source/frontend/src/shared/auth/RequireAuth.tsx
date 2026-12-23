import { Result, Spin } from 'antd';
import { Navigate, Outlet, useLocation, useMatch } from 'react-router';
import { ROUTES } from '../../routes';
import { useMe } from './useMe';

export interface LoginRedirectState {
  from: string;
}

export function RequireAuth() {
  const { data: me, isPending, isError } = useMe();
  const { pathname, search, hash } = useLocation();
  const onAccountPage = useMatch(ROUTES.account);
  if (isPending) return <Spin fullscreen />;
  if (isError)
    return (
      <Result status="error" title="Không kết nối được máy chủ ứng dụng" />
    );
  if (me === null || (me.mustChangePassword && !onAccountPage))
    return (
      <Navigate
        to={me === null ? ROUTES.login : ROUTES.account}
        replace
        state={{ from: pathname + search + hash } satisfies LoginRedirectState}
      />
    );
  return <Outlet />;
}
