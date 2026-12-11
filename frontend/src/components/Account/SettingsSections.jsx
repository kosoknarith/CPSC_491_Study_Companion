import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  updateAccount,
  uploadAvatar,
  removeAvatar,
  updatePreferences,
  changePassword,
  changeEmail,
} from "../../api/account";
import { useTheme } from "../../theme/themeContext";
import { settingsItems } from "./settingsItems";

function Section({ title, subtitle, children }) {
  return <section className="settings-detail" aria-labelledby="settings-section-title">
    <Link className="settings-mobile-back" to="/account/menu">← All settings</Link>
    <header className="settings-detail-heading"><h1 id="settings-section-title">{title}</h1><p>{subtitle}</p></header>
    {children}
  </section>;
}
function Group({ title, description, children }) {
  return <div className="settings-group"><div className="settings-group-heading"><h2>{title}</h2>{description && <p>{description}</p>}</div><div className="settings-card">{children}</div></div>;
}
function Item({ title, description, value, future = false }) {
  return <div className="settings-row"><div className="settings-row-info"><h3>{title}</h3>{description && <p>{description}</p>}</div><span className={future ? "settings-coming-soon" : "settings-row-value"}>{future ? "Coming soon" : value}</span></div>;
}
export function SettingsMenu() {
  return <section className="settings-menu-content" aria-label="Settings categories"><h1>Settings</h1><p>Choose what you want to manage.</p><div className="settings-mobile-list">{settingsItems.map(item => <Link key={item.path} to={`/account/${item.path}`} className="settings-mobile-item"><span aria-hidden="true">{item.symbol}</span><span><strong>{item.label}</strong><small>{item.detail}</small></span><span aria-hidden="true">›</span></Link>)}</div></section>;
}
export function ProfileSettings() {
  const { user, loading, error, retry, updateUser } = useOutletContext();
  const [draftName, setDraftName] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const fileRef = useRef(null);
  const name = user?.displayName || "Your profile";
  const editableName = draftName ?? (user?.displayName || "");
  const email = user?.email || "Not available";
  const initials = name === "Your profile" ? "?" : name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const createdAt = user?.createdAt && !Number.isNaN(new Date(user.createdAt).getTime())
    ? new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(new Date(user.createdAt))
    : "Not available";
  const run = async (operation, success) => {
    setBusy(true); setMessage(""); setActionError("");
    try { const result = await operation(); updateUser(result.user); setMessage(success); }
    catch (cause) { setActionError(cause.message || "Unable to save your changes."); }
    finally { setBusy(false); }
  };
  const saveName = async event => {
    event.preventDefault();
    if (!editableName.trim() || editableName.trim().length > 80 || busy) return;
    await run(() => updateAccount(editableName.trim()), "Display name updated.");
    setDraftName(null);
  };
  const submitEmailChange = async event => {
    event.preventDefault();
    if (busy) return;
    await run(() => changeEmail(newEmail, emailPassword), "Verification link sent. Your current email stays active until you verify the new address.");
    setNewEmail(""); setEmailPassword("");
  };
  const chooseFile = event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setActionError("Choose a JPEG, PNG, or WebP image no larger than 2 MB."); setMessage(""); return;
    }
    void run(() => uploadAvatar(file), "Profile photo updated.");
  };
  return <Section title="Profile" subtitle="Manage your personal information and how it appears in AI Study Companion.">
    {error && <div className="settings-inline-error" role="alert"><span>Unable to load your profile.</span><button type="button" onClick={retry}>Try again</button></div>}
    <Group title="Profile picture" description="JPEG, PNG, or WebP, up to 2 MB.">
      <div className="settings-profile-hero">
        <div className="settings-avatar" aria-hidden="true">{user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}</div>
        <div className="settings-profile-details"><h3>{loading ? "Loading profile…" : name}</h3><p>{loading ? "Checking account information" : email}</p>
          <div className="settings-profile-actions">
            <input ref={fileRef} type="file" className="settings-file-input" accept="image/jpeg,image/png,image/webp" aria-label="Choose profile photo" onChange={chooseFile} disabled={busy || loading || error} />
            <button type="button" disabled={busy || loading || error} onClick={() => fileRef.current?.click()}>{busy ? "Saving…" : "Change photo"}</button>
            {user?.avatarUrl && <button type="button" className="settings-text-button" disabled={busy} onClick={() => run(removeAvatar, "Profile photo removed.")}>Remove photo</button>}
          </div>
        </div>
      </div>
    </Group>
    <Group title="Personal information" description="Information associated with your signed-in account.">
      <form className="settings-name-form" onSubmit={saveName}>
        <label htmlFor="profile-display-name">Display name</label>
        <div className="settings-name-controls"><input id="profile-display-name" type="text" maxLength={80} value={editableName} onChange={event => setDraftName(event.target.value)} disabled={loading || error || busy} required />
          <button type="submit" disabled={loading || error || busy || !editableName.trim() || editableName.trim().length > 80 || editableName.trim() === (user?.displayName || "")}>{busy ? "Saving…" : "Save"}</button></div>
      </form>
      <Item title="Email address" value={loading ? "Loading…" : error ? "Unavailable" : email} />
      <Item title="Email verification" value={loading ? "Loading…" : error ? "Unavailable" : user?.emailVerified ? "Verified" : "Verification pending"} />
      {user?.pendingEmail && <p role="status">Email change pending for {user.pendingEmail}. Your current email remains active until verification.</p>}
      <form className="settings-name-form" onSubmit={submitEmailChange}>
        <h3>Change email</h3>
        <label htmlFor="account-new-email">New email address</label>
        <input id="account-new-email" type="email" autoComplete="email" value={newEmail} onChange={event => setNewEmail(event.target.value)} disabled={loading || error || busy} required />
        <label htmlFor="account-email-password">Current password</label>
        <input id="account-email-password" type="password" autoComplete="current-password" value={emailPassword} onChange={event => setEmailPassword(event.target.value)} disabled={loading || error || busy} required />
        <button type="submit" disabled={loading || error || busy || !newEmail.trim() || !emailPassword}>{busy ? "Sending…" : "Request email change"}</button>
      </form>
      <Item title="Member since" value={loading ? "Loading…" : error ? "Unavailable" : createdAt} />
    </Group>
    {actionError && <p className="settings-feedback settings-feedback-error" role="alert">{actionError}</p>}
    {message && <p className="settings-feedback" role="status">{message}</p>}
  </Section>;
}
export function SecuritySettings() {
  const { user, loading, error } = useOutletContext();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const submit = async event => {
    event.preventDefault();
    if (busy || loading || error) return;
    setMessage(""); setActionError("");
    if (!currentPassword) return setActionError("Enter your current password.");
    if (newPassword.length < 8 || newPassword.length > 128) return setActionError("New password must contain 8–128 characters.");
    if (newPassword !== confirmPassword) return setActionError("New passwords do not match.");
    if (newPassword === currentPassword) return setActionError("Choose a password different from your current password.");
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      setMessage("Password updated successfully.");
    } catch (cause) { setActionError(cause.message || "Unable to update your password."); }
    finally { setBusy(false); }
  };
  const disabled = loading || error || busy;
  return <Section title="Security" subtitle="Review your sign-in information and account protections.">
    <Group title="Sign-in details" description="Your account's current login information.">
      <Item title="Email address" description="Used to sign in and receive account-related messages." value={loading ? "Loading…" : error ? "Unavailable" : user?.email || "Not available"}/>
    </Group>
    <Group title="Change password" description="Confirm your current password before choosing a new one.">
      <form className="settings-password-form" onSubmit={submit}>
        <label htmlFor="security-current-password">Current password</label>
        <input id="security-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} disabled={disabled} required />
        <label htmlFor="security-new-password">New password</label>
        <input id="security-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} disabled={disabled} minLength={8} maxLength={128} aria-describedby="security-password-hint" required />
        <p id="security-password-hint" className="settings-password-hint">Use at least 8 characters and a password you haven't used before.</p>
        <label htmlFor="security-confirm-password">Confirm new password</label>
        <input id="security-confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={disabled} required />
        {actionError && <p className="settings-feedback settings-feedback-error" role="alert">{actionError}</p>}
        {message && <p className="settings-feedback" role="status">{message}</p>}
        <div className="settings-password-actions"><button type="submit" disabled={disabled}>{busy ? "Updating…" : "Update password"}</button></div>
      </form>
    </Group>
    <Group title="Account access" description="Keep your account recoverable and protected."><Item title="Account recovery" description="If you forget your password, use the existing recovery option on the sign-in page." value="Available at sign in"/><Item title="Email verification" description="Email confirmation is handled by your sign-in flow; account-status management is not yet available here." future/></Group>
  </Section>;
}
export function PreferenceSettings() {
  const { user, loading, error, retry, updateUser } = useOutletContext();
  const { preference, setPreference } = useTheme();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saved = user?.preferences?.theme || "system";

  const chooseTheme = async theme => {
    if (saving || loading || error || theme === preference) return;
    setSaveError("");
    setSaving(true);
    setPreference(theme); // Immediate feedback; revert if persistence fails.
    try {
      const result = await updatePreferences(theme);
      updateUser(result.user);
    } catch (cause) {
      setPreference(saved);
      setSaveError(cause.message || "Unable to save appearance preference. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return <Section title="Preferences" subtitle="Personalize the way AI Study Companion looks and feels.">
    {error && <div className="settings-inline-error" role="alert"><span>Unable to load your preferences.</span><button type="button" onClick={retry}>Try again</button></div>}
    <Group title="Appearance" description="Choose how the interface is displayed.">
      <div className="settings-appearance-row">
        <div className="settings-row-info"><h3>Theme</h3><p>System matches your device appearance.</p></div>
        <fieldset className="settings-theme-options" disabled={loading || error || saving} aria-label="Appearance theme">
          <legend className="sr-only">Appearance theme</legend>
          {["system", "light", "dark"].map(theme =>
            <label key={theme} className={preference === theme ? "settings-theme-option selected" : "settings-theme-option"}>
              <input type="radio" name="appearance-theme" value={theme} checked={preference === theme} onChange={() => void chooseTheme(theme)} />
              <span>{theme[0].toUpperCase() + theme.slice(1)}</span>
            </label>
          )}
        </fieldset>
      </div>
    </Group>
    {saving && <p className="settings-feedback" role="status">Saving appearance preference…</p>}
    {saveError && <p className="settings-feedback settings-feedback-error" role="alert">{saveError}</p>}
    <Group title="Interface" description="Additional personalization options may be added as the application grows."><Item title="Language" description="The interface currently uses English. Additional languages are not yet supported." value="English" /></Group>
  </Section>;
}
export function PrivacySettings() {
  return <Section title="Data & Privacy" subtitle="Understand your study information and account data controls.">
    <Group title="Your study data" description="Content you create and save while using study tools."><Item title="Saved materials" description="Documents, flashcards, summaries, and assignments are managed within their respective study tools." value="Managed in study tools"/><Item title="Account data controls" description="Additional account-wide privacy and data controls are planned." future /></Group>
    <Group title="Account lifecycle" description="Destructive account actions require additional safeguards."><Item title="Delete account" description="Account deletion and associated data cleanup are not available in this sprint." future /></Group>
  </Section>;
}
