import { useState } from "react";
import { AlertCircle, Check, Loader } from "lucide-react";
import { C } from "./domain.js";

export default function LoginPage({ companyName, attemptLogin }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!login || !password || busy) return;
    setError("");
    setBusy(true);
    const result = await attemptLogin(login, password);
    setBusy(false);
    if (!result.ok) setError(result.reason);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md flex flex-col gap-6">
        <div className="text-center select-none">
          <div className="text-xs uppercase"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.25em" }}>
            Supply Desk
          </div>
          <h1 className="text-3xl mt-1"
            style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, letterSpacing: "-0.02em" }}>
            {companyName}
          </h1>
          <div className="text-sm mt-2" style={{ color: C.inkSoft }}>
            Войдите в систему заявок и закупок
          </div>
        </div>

        <div className="rounded-3xl p-6 flex flex-col gap-4"
          style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Логин</div>
            <input value={login} onChange={(e) => { setLogin(e.target.value); setError(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
              placeholder="например: chef" autoComplete="username" autoFocus
              className="w-full px-3 py-3 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${error ? C.brick : C.rule}` }} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Пароль</div>
            <input type="password" value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
              placeholder="••••••••" autoComplete="current-password"
              className="w-full px-3 py-3 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${error ? C.brick : C.rule}` }} />
          </div>
          {error && (
            <div className="text-xs px-3 py-2 rounded-lg flex items-center gap-2"
              style={{ background: "#fbe8df", color: C.brickDeep }}>
              <AlertCircle size={12} /> {error}
            </div>
          )}
          <button onClick={submit} disabled={!login || !password || busy}
            className="w-full py-3 rounded-full text-sm font-semibold flex items-center gap-2 justify-center"
            style={{ background: (!login || !password) ? C.rule : C.brick,
              color: "#fff", opacity: (!login || !password || busy) ? 0.6 : 1 }}>
            {busy ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
            {busy ? "Входим..." : "Войти"}
          </button>
        </div>

        <div className="text-xs text-center" style={{ color: C.inkSoft, opacity: 0.6 }}>
          Нет доступа? Обратитесь к администратору вашего отдела или к топ-админу.
        </div>
      </div>
    </div>
  );
}
