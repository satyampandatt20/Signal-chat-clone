"use client";

import { FormEvent, useState } from "react";
import { api, setSession } from "@/lib/api";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { ISignalLogo } from "./Icons";

const DEMO = [
  { name: "Satyam Sharma", username: "satyam", phone: "+917015683316", region: "IN", color: "#4F6DF5" },
  { name: "Raghav Verma", username: "raghav", phone: "+919811223344", region: "IN", color: "#5C85B8" },
  { name: "Ananya Iyer", username: "ananya", phone: "+919820445566", region: "IN", color: "#7B61FF" },
  { name: "Alice Chen", username: "alice", phone: "+15550000001", region: "US", color: "#2C6BED" },
  { name: "Bob Martinez", username: "bob", phone: "+15550000002", region: "US", color: "#C73939" },
  { name: "Charlie Nguyen", username: "charlie", phone: "+15550000012", region: "UK", color: "#3A9A4A" },
  { name: "Kenji Sato", username: "kenji", phone: "+819012345678", region: "JP", color: "#E67E22" },
];

const COLORS = ["#2C6BED", "#4F6DF5", "#C73939", "#3A9A4A", "#C79339", "#9B59B6", "#1ABC9C", "#E67E22"];

export function Onboarding({ onAuthed }: { onAuthed: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [step, setStep] = useState<"form" | "otp">("form");
  const [identifier, setIdentifier] = useState("+917015683316");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [avatarColor, setAvatarColor] = useState("#2C6BED");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [otp, setOtp] = useState("123456");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        if (!username.trim() || !displayName.trim()) {
          setError("Username and display name are required");
          setBusy(false);
          return;
        }
        await api.register({
          username: username.trim(),
          phone: phone.trim() || undefined,
          display_name: displayName.trim(),
          password: password || undefined,
          avatar_color: avatarColor,
        });
      } else if (!identifier.trim()) {
        setError("Enter your phone number or username");
        setBusy(false);
        return;
      }
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result =
        mode === "register"
          ? await api.verify({
              identifier: username.trim(),
              phone: phone.trim() || undefined,
              otp: otp.trim(),
              username: username.trim(),
              display_name: displayName.trim(),
              password: password || undefined,
              avatar_color: avatarColor,
            })
          : await api.login({
              identifier: identifier.trim(),
              otp: otp.trim(),
              password: password || undefined,
            });

      setSession(result.token, result.user);
      let finalUser = result.user;
      if (mode === "register" && avatarFile) {
        try {
          finalUser = await api.uploadAvatar(avatarFile);
          setSession(result.token, finalUser);
        } catch {
          // Non-fatal
        }
      }
      onAuthed(finalUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function quickLogin(demoIdentifier: string) {
    setError("");
    setBusy(true);
    try {
      const result = await api.login({ identifier: demoIdentifier, otp: "123456" });
      setSession(result.token, result.user);
      onAuthed(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] px-4 py-8 text-[#121212]">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#3A76F0] text-white shadow-lg shadow-[#3A76F0]/25">
            <ISignalLogo className="h-10 w-10" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Signal</h1>
          <p className="mt-1 text-xs text-[#686b73]">Speak Freely</p>
        </div>

        <div className="mb-4 grid grid-cols-2 rounded-xl border border-[#e2e4e8] bg-white p-1 shadow-xs">
          <button
            type="button"
            className={`rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
              mode === "login" ? "bg-[#2C6BED] text-white" : "text-[#686b73] hover:text-[#121212]"
            }`}
            onClick={() => {
              setMode("login");
              setStep("form");
              setError("");
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
              mode === "register" ? "bg-[#2C6BED] text-white" : "text-[#686b73] hover:text-[#121212]"
            }`}
            onClick={() => {
              setMode("register");
              setStep("form");
              setError("");
            }}
          >
            Create account
          </button>
        </div>

        {step === "form" ? (
          <form
            onSubmit={submitForm}
            className="space-y-3 rounded-2xl border border-[#e2e4e8] bg-white p-6 shadow-sm"
          >
            {mode === "login" ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Phone number or username
                  </label>
                  <input
                    className="field"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="+917015683316 or alice"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Password <span className="normal-case text-[#989aa6]">(optional for OTP login)</span>
                  </label>
                  <input
                    type="password"
                    className="field"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="password123"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-4 pb-1">
                  <label className="relative cursor-pointer" title="Upload profile photo">
                    <Avatar
                      name={displayName || username || "New"}
                      color={avatarColor}
                      avatarUrl={avatarPreview}
                      size={56}
                    />
                    <span className="absolute -bottom-1 -right-1 rounded-full bg-[#2C6BED] px-1.5 py-0.5 text-[10px] font-medium text-white">
                      Edit
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setAvatarFile(f);
                        setAvatarPreview(URL.createObjectURL(f));
                      }}
                    />
                  </label>
                  <div className="flex-1">
                    <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-[#686b73]">
                      Avatar color
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setAvatarColor(c);
                            setAvatarFile(null);
                            setAvatarPreview(null);
                          }}
                          className={`h-5 w-5 rounded-full transition cursor-pointer ${
                            avatarColor === c && !avatarPreview
                              ? "ring-2 ring-[#121212] ring-offset-2 ring-offset-white"
                              : ""
                          }`}
                          style={{ background: c }}
                          aria-label={`Color ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Display name *
                  </label>
                  <input
                    className="field"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Aarav Gupta"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Username *
                  </label>
                  <input
                    className="field"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="aarav_gupta"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Phone number <span className="normal-case text-[#989aa6]">(optional)</span>
                  </label>
                  <input
                    className="field"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98112 23344"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#686b73]">
                    Password <span className="normal-case text-[#989aa6]">(optional, min 6 chars)</span>
                  </label>
                  <input
                    type="password"
                    className="field"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a password"
                  />
                </div>
              </>
            )}

            {error ? (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
            ) : null}

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Please wait…" : "Continue"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={submitOtp}
            className="space-y-4 rounded-2xl border border-[#e2e4e8] bg-white p-6 shadow-sm"
          >
            <div>
              <h2 className="text-base font-semibold">Verify your account</h2>
              <p className="mt-1 text-sm text-[#686b73]">
                Enter the 6-digit verification code for{" "}
                <span className="font-medium text-[#121212]">
                  {mode === "register" ? `@${username}` : identifier}
                </span>
                . Development OTP: <span className="font-mono font-semibold text-[#2C6BED]">123456</span>
              </p>
            </div>
            <input
              className="field text-center font-mono text-lg tracking-[0.45em]"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
              autoFocus
            />
            {error ? (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                <p>{error}</p>
                {mode === "login" && error.toLowerCase().includes("no account") ? (
                  <button
                    type="button"
                    className="mt-1.5 text-xs font-medium text-[#2C6BED] underline cursor-pointer"
                    onClick={() => {
                      const val = identifier.trim();
                      if (/^[+\d\s\-()]+$/.test(val)) {
                        setPhone(val);
                      } else {
                        setUsername(val.replace(/^@/, ""));
                      }
                      setMode("register");
                      setStep("form");
                      setError("");
                    }}
                  >
                    Create a new account with {identifier.trim()} →
                  </button>
                ) : null}
              </div>
            ) : null}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Verifying…" : "Verify & Continue"}
            </button>
            <button
              type="button"
              className="w-full text-center text-sm text-[#2C6BED] hover:underline cursor-pointer"
              onClick={() => {
                setStep("form");
                setError("");
              }}
            >
              Back
            </button>
          </form>
        )}

        <div className="mt-5 rounded-2xl border border-[#e2e4e8] bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#686b73]">
              Quick Sign-In · Verification code: 123456
            </p>
            <span className="text-[11px] text-[#989aa6]">Pass: password123</span>
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {DEMO.map((d) => (
              <div
                key={d.username}
                className="flex items-center justify-between rounded-xl px-2 py-1.5 text-sm hover:bg-[#f1f2f4]"
              >
                <button
                  type="button"
                  className="flex flex-1 items-center gap-2.5 text-left cursor-pointer"
                  onClick={() => quickLogin(d.username)}
                  disabled={busy}
                >
                  <Avatar name={d.name} color={d.color} size={30} />
                  <div>
                    <div className="flex items-center gap-1.5 font-medium leading-tight">
                      <span>{d.name}</span>
                      <span className="rounded bg-[#ededed] px-1.5 py-0.2 text-[10px] font-semibold text-[#686b73]">
                        {d.region}
                      </span>
                    </div>
                    <div className="text-xs text-[#686b73]">
                      @{d.username} · {d.phone}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => quickLogin(d.username)}
                  className="rounded-lg bg-[#ededed] px-2.5 py-1 text-xs font-medium text-[#2C6BED] hover:bg-[#2C6BED] hover:text-white cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
