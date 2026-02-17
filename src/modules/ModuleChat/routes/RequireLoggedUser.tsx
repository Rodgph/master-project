import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getLoggedUser } from "../auth/loggedUser";

export function RequireLoggedUser() {
  const location = useLocation();
  const loggedUser = getLoggedUser();

  if (!loggedUser) {
    return <Navigate replace state={{ from: location.pathname }} to="/login" />;
  }

  return <Outlet />;
}
