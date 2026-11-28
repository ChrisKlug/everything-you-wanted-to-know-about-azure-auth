import { useEffect, useState } from "react";
import { bff, type Mode, type User } from "./bff";
import { TraceView } from "./TraceView";
import { SnippetViewer } from "./SnippetViewer";
import { SignIn } from "./SignIn";

type Tab = "requests" | "code";

// Damon's screen: what the app just did, request by request, and the code that did it.
export function App() {
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [modes, setModes] = useState<Mode[]>([]);
  const [tab, setTab] = useState<Tab>("requests");
  const [traceVersion, setTraceVersion] = useState(0);

  useEffect(() => {
    bff.user().then(setUser).catch(() => setUser({ isAuthenticated: false }));
  }, []);

  // Modes change from the Aspire dashboard, not from here, so keep looking.
  useEffect(() => {
    const load = () => bff.modes().then(setModes).catch(() => {});
    load();
    const timer = window.setInterval(load, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const logout = async () => {
    await bff.logout();
    setUser({ isAuthenticated: false });
  };

  const clear = async () => {
    await bff.clearTrace();
    setTraceVersion((version) => version + 1);
  };

  return (
    <div className="app">
      <header className="bar">
        <h1>What really happens</h1>
        <nav className="tabs">
          <button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}>Requests</button>
          <button className={tab === "code" ? "active" : ""} onClick={() => setTab("code")}>Code</button>
        </nav>
        <div className="modes" title="Set from the Aspire dashboard">
          {modes.map((mode) => (
            <span key={mode.key} className="mode">{mode.label}: <strong>{mode.valueLabel}</strong></span>
          ))}
        </div>
        <div className="who">
          {user.isAuthenticated ? (
            <>
              <span>{user.name}</span>
              <button onClick={logout}>Log out</button>
            </>
          ) : null}
          <button onClick={clear} title="Forget the requests on screen">Clear</button>
        </div>
      </header>
      <main>
        {tab === "requests" ? (
          <>
            <SignIn user={user} />
            <TraceView key={traceVersion} />
          </>
        ) : (
          <SnippetViewer />
        )}
      </main>
    </div>
  );
}
