import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_VEHICLE_IMAGE,
  MAX_STORED_DATA_URL_LENGTH,
  getInitials,
  getUserPhotoUrl,
  getVehiclePhotoUrl,
  hasCustomVehiclePhoto,
  isValidImageUrl,
  MAX_IMAGE_FILE_MB,
  MAX_IMAGE_FILE_BYTES,
  validateImageFile,
} from "./profileImages.js";
import { emptyVehicle, getVehicles, payloadForVehicles } from "./vehicleData.js";

test("getInitials extracts up to two uppercase initials", () => {
  assert.equal(getInitials("Demo Driver"), "DD");
  assert.equal(getInitials("Alex"), "A");
  assert.equal(getInitials("  sarah   jane  smith "), "SJ");
  assert.equal(getInitials(""), "?");
});

test("isValidImageUrl accepts http, https, and bounded image data URLs", () => {
  assert.equal(isValidImageUrl("https://example.com/car.jpg"), true);
  assert.equal(isValidImageUrl("http://localhost:3000/avatar.png"), true);
  assert.equal(isValidImageUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg=="), true);

  assert.equal(isValidImageUrl("javascript:alert(1)"), false);
  assert.equal(isValidImageUrl("ftp://example.com/car.jpg"), false);
  assert.equal(isValidImageUrl("not-a-url"), false);
  assert.equal(isValidImageUrl(""), false);

  const oversized = `data:image/jpeg;base64,${"A".repeat(MAX_STORED_DATA_URL_LENGTH + 1)}`;
  assert.equal(isValidImageUrl(oversized), false);
});

test("getUserPhotoUrl prefers profile.photoUrl and falls back to user.photoURL", () => {
  assert.equal(
    getUserPhotoUrl(
      { photoUrl: "https://example.com/custom.jpg" },
      { photoURL: "https://example.com/google.jpg" },
    ),
    "https://example.com/custom.jpg",
  );
  assert.equal(
    getUserPhotoUrl({}, { photoURL: "https://example.com/google.jpg" }),
    "https://example.com/google.jpg",
  );
  assert.equal(
    getUserPhotoUrl({ photoUrl: "javascript:alert(1)" }, { photoURL: "" }),
    "",
  );
});

test("getVehiclePhotoUrl and hasCustomVehiclePhoto handle custom and default photos", () => {
  const custom = { photoUrl: "https://example.com/wrx.jpg" };
  assert.equal(hasCustomVehiclePhoto(custom), true);
  assert.equal(getVehiclePhotoUrl(custom), "https://example.com/wrx.jpg");

  const empty = { photoUrl: "" };
  assert.equal(hasCustomVehiclePhoto(empty), false);
  assert.equal(getVehiclePhotoUrl(empty), DEFAULT_VEHICLE_IMAGE);
});

test("vehicleData preserves photoUrl across emptyVehicle, getVehicles, and payloadForVehicles", () => {
  const vehicle = {
    ...emptyVehicle(),
    Year: "2022",
    Make: "Subaru",
    Model: "WRX",
    photoUrl: "https://example.com/wrx.jpg",
  };
  const payload = payloadForVehicles({ name: "Driver" }, [vehicle], 0);
  assert.equal(payload.photoUrl, "https://example.com/wrx.jpg");
  assert.equal(payload.Vehicles[0].photoUrl, "https://example.com/wrx.jpg");

  const list = getVehicles(payload);
  assert.equal(list[0].photoUrl, "https://example.com/wrx.jpg");
});
test("maximum image upload limit is 15 MB", () => {
  assert.equal(MAX_IMAGE_FILE_MB, 15);
  assert.equal(MAX_IMAGE_FILE_BYTES, 15_000_000);
});

test("accepts images below the original upload limit", () => {
  const file = {
    type: "image/jpeg",
    size: 5 * 1024 * 1024,
  };

  assert.equal(validateImageFile(file), true);
});

test("accepts images above the previous 10 MB limit", () => {
  const file = {
    type: "image/png",
    size: 12 * 1024 * 1024,
  };

  assert.equal(validateImageFile(file), true);
});

test("accepts images exactly at the maximum upload limit", () => {
  const file = {
    type: "image/jpeg",
    size: MAX_IMAGE_FILE_BYTES,
  };

  assert.equal(validateImageFile(file), true);
});

test("rejects images one byte above the maximum limit", () => {
  const file = {
    type: "image/jpeg",
    size: MAX_IMAGE_FILE_BYTES + 1,
  };

  assert.throws(
    () => validateImageFile(file),
    /Image file must be 15 MB or smaller/
  );
});

test("rejects non-image files", () => {
  const file = {
    type: "application/pdf",
    size: 1024,
  };

  assert.throws(
    () => validateImageFile(file),
    /Please choose a valid image file/
  );
});

test("rejects empty image files", () => {
  const file = {
    type: "image/png",
    size: 0,
  };

  assert.throws(
    () => validateImageFile(file),
    /Image file is empty or invalid/
  );
});

test("rejects missing image files", () => {
  assert.throws(
    () => validateImageFile(null),
    /Please choose a valid image file/
  );
});

test("rejects images with invalid file sizes", () => {
  const file = {
    type: "image/jpeg",
    size: -1,
  };

  assert.throws(
    () => validateImageFile(file),
    /Image file is empty or invalid/
  );
});

test("accepts supported image formats", () => {
  for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
    assert.equal(validateImageFile({ type, size: 1024 }), true);
  }
});

test("rejects unsupported image formats", () => {
  for (const type of ["image/svg+xml", "image/tiff", "image/heic"]) {
    assert.throws(
      () => validateImageFile({ type, size: 1024 }),
      /Please choose a valid image file/
    );
  }
});

test("compressed image storage limit remains unchanged", () => {
  assert.equal(MAX_STORED_DATA_URL_LENGTH, 350000);
});