import { type FormEvent, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { EdgeBackButton } from "../components/layout/EdgeBackButton";
import { RouteButton } from "../components/buttons/RouteButton";
import { setLoggedUser, getLoggedUser } from "../auth/loggedUser";
import { loginWithBasicUserName } from "../auth/profileService";
import "./Login.css";

export function Login() {
  const navigate = useNavigate();
  const alreadyLoggedUser = useMemo(() => getLoggedUser(), []);
  const [userName, setUserName] = useState(alreadyLoggedUser?.userName ?? "");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (alreadyLoggedUser) {
    return <Navigate replace to="/" />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsLoading(true);

    try {
      const loggedUser = await loginWithBasicUserName(userName);
      setLoggedUser(loggedUser);
      navigate("/", { replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao entrar.";
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="login-page">
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/login" />
      <section className="login-card">
        <h1 className="login-title">Login basico</h1>
        <p className="login-subtitle">
          Entre apenas com nome de usuario. Sem autenticacao por email.
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <input
            className="login-input"
            name="userName"
            onChange={(event) => setUserName(event.target.value)}
            placeholder="Seu nome de usuario"
            type="text"
            value={userName}
          />

          <RouteButton
            className="login-submit-button"
            disabled={isLoading}
            type="submit"
          >
            {isLoading ? "Entrando..." : "Entrar"}
          </RouteButton>
        </form>

        {errorMessage ? (
          <p className="login-error">{errorMessage}</p>
        ) : null}
      </section>
    </main>
  );
}



