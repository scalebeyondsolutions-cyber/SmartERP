"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm({ isConfigured }: { isConfigured: boolean }) {
  const [state, formAction, isPending] = useActionState(signIn, initialState);

  return (
    <form action={formAction} className="login-form">
      <label htmlFor="email">Work email or username</label>
      <input
        id="email"
        name="email"
        type="text"
        placeholder="you@company.com or admin.CODE"
        autoComplete="username"
        required
      />

      <div className="label-row">
        <label htmlFor="password">Password</label>
      </div>
      <input
        id="password"
        name="password"
        type="password"
        placeholder="Enter your password"
        autoComplete="current-password"
        required
      />

      <label className="remember-option">
        <input type="checkbox" name="remember" />
        <span>Remember me</span>
      </label>

      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}

      <button className="primary-button" type="submit" disabled={!isConfigured || isPending}>
        {isPending ? "Signing in..." : "Sign in"}
        {!isPending && <span aria-hidden="true">→</span>}
      </button>
    </form>
  );
}
