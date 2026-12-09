import { useEffect, useRef, useState } from "react";
import {
  compressImageFile,
  isValidImageUrl,
  MAX_IMAGE_FILE_MB,
} from "../lib/profileImages.js";
import { saveUserProfile } from "../lib/userProfile.js";
import UserAvatar from "./UserAvatar.jsx";

function UserProfileModalContent({
  onClose,
  user,
  profile,
  displayName,
  currentPhotoUrl,
  onSaved,
}) {
  const [name, setName] = useState(profile?.name || displayName || "");
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || "");
  const [urlInput, setUrlInput] = useState(
    profile?.photoUrl && !profile.photoUrl.startsWith("data:")
      ? profile.photoUrl
      : "",
  );
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [saving, onClose]);

  const previewUrl = photoUrl || (photoUrl === "" ? user?.photoURL || "" : currentPhotoUrl);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      const compressed = await compressImageFile(file, { maxSize: 320, quality: 0.82 });
      setPhotoUrl(compressed);
      setUrlInput("");
      setShowUrlInput(false);
    } catch (uploadError) {
      setError(uploadError.message);
    }
  }

  function handleApplyUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError("Enter an image URL or upload a photo.");
      return;
    }
    if (!isValidImageUrl(trimmed)) {
      setError("Enter a valid http:// or https:// image URL.");
      return;
    }
    setError("");
    setPhotoUrl(trimmed);
    setShowUrlInput(false);
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!user) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Display name cannot be empty.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveUserProfile(user.uid, {
        ...(profile || {}),
        name: trimmedName,
        photoUrl: photoUrl || "",
      });
      onSaved?.("Driver profile updated.");
      onClose();
    } catch (saveError) {
      setError(`Could not save profile: ${saveError.message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="profile-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="driver-profile-modal-title"
      >
        <div className="profile-modal-header">
          <div>
            <p className="eyebrow orange">Driver profile</p>
            <h2 id="driver-profile-modal-title">Edit profile &amp; photo</h2>
          </div>
          <button
            type="button"
            className="profile-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close driver profile"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSave} className="profile-modal-body">
          <div className="profile-avatar-editor">
            <UserAvatar
              photoUrl={previewUrl}
              displayName={name || displayName}
              className="avatar avatar-lg"
            />
            <div className="profile-avatar-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="secondary-button"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
                title={`Maximum file size: ${MAX_IMAGE_FILE_MB} MB`}
              >
                Upload photo
              </button>
              <small className="profile-upload-hint">
                Max file size: {MAX_IMAGE_FILE_MB} MB
              </small>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowUrlInput((prev) => !prev)}
                disabled={saving}
              >
                {showUrlInput ? "Hide URL" : "Use image URL"}
              </button>
              {photoUrl && (
                <button
                  type="button"
                  className="profile-remove-link"
                  onClick={() => {
                    setPhotoUrl("");
                    setUrlInput("");
                    setError("");
                  }}
                  disabled={saving}
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          {showUrlInput && (
            <div className="profile-url-row">
              <input
                type="url"
                value={urlInput}
                onChange={(event) => setUrlInput(event.target.value)}
                placeholder="https://example.com/avatar.jpg"
                aria-label="Profile picture URL"
              />
              <button
                type="button"
                className="secondary-button"
                onClick={handleApplyUrl}
                disabled={saving}
              >
                Apply
              </button>
            </div>
          )}

          <label className="profile-modal-field">
            <span>Display name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              maxLength={60}
            />
          </label>

          {error && (
            <p className="form-message error-message" role="alert">
              {error}
            </p>
          )}

          <div className="profile-modal-footer">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function UserProfileModal({ open, ...props }) {
  if (!open) return null;
  return <UserProfileModalContent {...props} />;
}
