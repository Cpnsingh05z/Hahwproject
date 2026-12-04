import axios from "axios";
import { useState, useEffect } from "react";
import DevicePage from "./DevicePage";
import railwayLoginImg from "./assets/railway-login.jpg";

const hasStoredSession = () => {
  try {
    return Boolean(localStorage.getItem("token"));
  } catch {
    return false;
  }
};

function App() {
  const [isSignup, setIsSignup] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(hasStoredSession);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  // Sync logout/login across browser tabs; never auto-logout while session token exists
  useEffect(() => {
    const handleStorageChange = (event) => {
      if (event.key === "token") {
        setIsLoggedIn(Boolean(event.newValue));
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prevForm) => ({
      ...prevForm,
      [name]: value,
    }));
  };

  // Signup and Login
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setMessageType("info");

    try {
      setLoading(true);

      if (isSignup) {
        // SIGNUP API
        const response = await axios.post(
          "http://localhost:5000/api/auth/signup",
          {
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
          }
        );

        setMessage(response.data.message || "Registration successful. Please sign in.");
        setMessageType("success");

        // Switch to Sign In
        setIsSignup(false);

        setForm({
          name: "",
          email: form.email.trim(),
          password: "",
        });
      } else {
        // LOGIN API
        const response = await axios.post(
          "http://localhost:5000/api/auth/login",
          {
            email: form.email.trim(),
            password: form.password,
          }
        );

        // Store JWT token & user information persistently until explicit logout
        localStorage.setItem("token", response.data.token);
        localStorage.setItem("user", JSON.stringify(response.data.user));

        setIsLoggedIn(true);
        setMessage("");
      }
    } catch (error) {
      console.error(
        "Authentication Error:",
        error.response?.data || error.message
      );

      setMessageType("error");
      setMessage(
        error.response?.data?.message || "Unable to connect to server"
      );
    } finally {
      setLoading(false);
    }
  };

  // Explicit Logout
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setIsLoggedIn(false);
    setIsSignup(false);

    setForm({
      name: "",
      email: "",
      password: "",
    });

    setMessage("");
    setMessageType("info");
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      window.history.replaceState(null, "", "/");
    }
  };

  // Dashboard
  if (isLoggedIn) {
    return <DevicePage onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-6xl min-h-[640px] bg-white rounded-3xl overflow-hidden shadow-2xl shadow-slate-900/10 border border-slate-200/80 grid md:grid-cols-2">
        {/* Left Form Section */}
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10">
          {/* Brand Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-extrabold text-white shadow-md shadow-indigo-600/30">
                H
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  HAHW<span className="text-indigo-600">.</span>
                </h1>
                <p className="text-[11px] font-medium text-slate-400">
                  Railway IoT Monitoring
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200/70">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              System Online
            </span>
          </div>

          {/* Auth Card Body */}
          <div className="my-8 w-full max-w-md mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {isSignup ? "Create operator account" : "Welcome back"}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              {isSignup
                ? "Register to access live railway axle and wheel monitoring."
                : "Sign in to monitor KNT & AMRO stations and train warnings."}
            </p>

            {/* Sign In / Sign Up Segmented Control */}
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setIsSignup(false);
                  setMessage("");
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                  !isSignup
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Sign In
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSignup(true);
                  setMessage("");
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                  isSignup
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Status / Error Message */}
            {message && (
              <div
                className={`mt-5 rounded-xl border px-4 py-3 text-sm font-medium ${
                  messageType === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : messageType === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700"
                }`}
              >
                {message}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {isSignup && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Full Name
                  </label>

                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Enter your full name"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Email Address
                </label>

                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@company.com"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Password
                </label>

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Enter your password"
                    required
                    minLength={6}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 pr-16 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
              >
                {loading
                  ? "Signing in..."
                  : isSignup
                  ? "Create Account"
                  : "Sign In to Console"}
              </button>
            </form>

            {/* Switch Mode */}
            <p className="mt-6 text-center text-sm text-slate-500">
              {isSignup ? "Already have an account?" : "Don't have an account?"}
              <button
                type="button"
                onClick={() => {
                  setIsSignup(!isSignup);
                  setMessage("");
                }}
                className="ml-1.5 font-semibold text-indigo-600 hover:text-indigo-700"
              >
                {isSignup ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
            <span>Carril Solutions Pvt. Ltd.</span>
            <span>Persistent session until logout</span>
          </div>
        </div>

        {/* Right Railway Hero Section */}
        <div className="hidden md:block relative min-h-[640px] bg-slate-950">
          <img
            src={railwayLoginImg}
            alt="Modern passenger train on railway tracks"
            className="absolute inset-0 h-full w-full object-cover"
          />

          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/20" />

          {/* Top Floating Badge */}
          <div className="absolute top-8 left-8 right-8 flex items-center justify-between">
            <span className="rounded-full border border-white/15 bg-slate-950/55 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
              Northern Railway &bull; Moradabad Division
            </span>
          </div>

          {/* Bottom Content */}
          <div className="absolute bottom-9 left-8 right-8 text-white">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-indigo-300">
              HAHW Detection Platform
            </p>

            <h2 className="mt-2.5 text-3xl font-bold leading-snug tracking-tight">
              Smarter Monitoring.
              <br />
              Safer Railways.
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-200">
              Real-time trackside thermal telemetry for axle boxes, brake discs,
              and wheels across Passenger, LHB, Loco, and Goods rolling stock.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                <p className="text-[11px] text-indigo-200">Stations</p>
                <p className="mt-0.5 text-sm font-bold">KNT &amp; AMRO</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                <p className="text-[11px] text-indigo-200">Detection</p>
                <p className="mt-0.5 text-sm font-bold">Hot &amp; Warm</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                <p className="text-[11px] text-indigo-200">Telemetry</p>
                <p className="mt-0.5 text-sm font-bold">24/7 Live IST</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
