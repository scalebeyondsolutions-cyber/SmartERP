"use client";

import { createCompanyUser, updateCompanyUser } from "@/app/dashboard/admin-actions";

type RoleOption = { id: string; name: string };

export function UserForm({
  roles,
  user,
}: {
  roles: RoleOption[];
  user?: { id: string; username: string | null; business_role_id: string | null };
}) {
  const action = user ? updateCompanyUser : createCompanyUser;
  return (
    <form className="admin-form" action={action}>
      {user && <input type="hidden" name="user_id" value={user.id} />}
      <label className="admin-field">
        <span>Username <b aria-hidden="true">*</b></span>
        <input name="username" required defaultValue={user?.username ?? ""} placeholder="e.g. sales.user" />
      </label>
      <label className="admin-field">
        <span>Role <b aria-hidden="true">*</b></span>
        <select name="business_role_id" required defaultValue={user?.business_role_id ?? ""}>
          <option value="">Select role</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>
      </label>
      <label className="admin-field">
        <span>{user ? "New Password (optional)" : "Password"}{!user && <b aria-hidden="true"> *</b>}</span>
        <input name="password" type="password" autoComplete="new-password" required={!user} />
      </label>
      <p className="admin-help">Users sign in with their username and password. User accounts are limited to this company.</p>
      <div className="admin-form-actions">
        <button className="primary-button" type="submit">Save User</button>
        <a className="secondary-button" href="/dashboard/users">Cancel</a>
      </div>
    </form>
  );
}
