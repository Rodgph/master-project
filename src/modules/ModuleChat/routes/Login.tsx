import { type FormEvent, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { EdgeBackButton } from "../Components/EdgeBackButton";
import { setLoggedUser, getLoggedUser } from "../auth/loggedUser";
import { loginWithBasicUserName } from "../auth/profileService";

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
    <main
      style={{
        alignItems: "center",
        backgroundColor: "#000000",
        display: "flex",
        justifyContent: "center",
        minHeight: "100vh",
        padding: "12px",
        position: "relative",
      }}
    >
      <EdgeBackButton ariaLabel="Voltar" enableEscape={false} fallbackPath="/login" />
      <section
        style={{
          backgroundColor: "#020202",
          borderRadius: "20px",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          maxWidth: "400px",
          padding: "14px",
          width: "100%",
        }}
      >
        <h1 style={{ color: "#f5f5f5", fontSize: "18px", margin: 0 }}>Login basico</h1>
        <p style={{ color: "#7a7a7a", fontSize: "12px", margin: 0 }}>
          Entre apenas com nome de usuario. Sem autenticacao por email.
        </p>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "8px" }}
        >
          <input
            className="list-chats-search-input"
            name="userName"
            onChange={(event) => setUserName(event.target.value)}
            placeholder="Seu nome de usuario"
            style={{
              backgroundColor: "#020202",
              border: "none",
              borderRadius: "18px",
              color: "#7a7a7a",
              minHeight: "34px",
              outline: "none",
              paddingLeft: "10px",
              width: "100%",
            }}
            type="text"
            value={userName}
          />

          <button
            disabled={isLoading}
            style={{
              backgroundColor: "#00ff66",
              border: "none",
              borderRadius: "12px",
              color: "#041106",
              cursor: isLoading ? "not-allowed" : "pointer",
              fontWeight: 600,
              maxHeight: "none",
              maxWidth: "none",
              minHeight: "36px",
              minWidth: "100%",
              opacity: isLoading ? 0.7 : 1,
              width: "100%",
            }}
            type="submit"
          >
            {isLoading ? "Entrando..." : "Entrar"}
          </button>
        </form>

        {errorMessage ? (
          <p style={{ color: "#ff8f8f", fontSize: "12px", margin: 0 }}>{errorMessage}</p>
        ) : null}
      </section>
    </main>
  );
}
