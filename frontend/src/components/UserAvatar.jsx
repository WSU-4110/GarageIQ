import { useState } from "react";
import { getInitials } from "../lib/profileImages.js";

export default function UserAvatar({
  photoUrl = "",
  displayName = "",
  className = "avatar",
  alt = "",
}) {
  const [failedUrl, setFailedUrl] = useState("");
  const showImage = Boolean(photoUrl && failedUrl !== photoUrl);

  return (
    <div className={className}>
      {showImage ? (
        <img
          src={photoUrl}
          alt={alt || `${displayName || "Driver"} profile picture`}
          onError={() => setFailedUrl(photoUrl)}
        />
      ) : (
        getInitials(displayName)
      )}
    </div>
  );
}
