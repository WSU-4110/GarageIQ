"""Google Places Text Search adapter. Never expose provider credentials to the browser."""
from dataclasses import dataclass
from math import asin, cos, isfinite, radians, sin, sqrt
import re
from urllib.parse import quote

import httpx
from pydantic import HttpUrl, ValidationError

PLACES_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = (
    "places.location,places.id,places.displayName,places.formattedAddress,"
    "places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber,places.rating,nextPageToken"
)

ORIGIN_FIELDS = "places.location,places.types,places.addressComponents"

SERVICE_TERMS = {
    "performance": "automotive performance shops",
    "tuning": "automotive ECU tuning dyno performance shops",
    "exhaust": "automotive exhaust fabrication performance shops",
    "suspension": "automotive performance suspension shops",
    "brakes": "automotive performance brake shops",
    "general": "auto repair shops",
}


def distance_miles(center: dict, point: dict) -> float:
    lat1, lat2 = radians(center["latitude"]), radians(point["latitude"])
    delta_lon = radians(point["longitude"] - center["longitude"])
    haversine = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin(delta_lon / 2) ** 2
    return 2 * 3958.76 * asin(sqrt(min(1.0, haversine)))


class InvalidSearchLocation(ValueError):
    pass


def valid_coordinates(point: object) -> bool:
    if not isinstance(point, dict):
        return False
    lat, lon = point.get("latitude"), point.get("longitude")
    return (
        type(lat) in (int, float) and type(lon) in (int, float)
        and -90 <= lat <= 90 and -180 <= lon <= 180
        and isfinite(lat) and isfinite(lon)
    )


def valid_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        HttpUrl(value)
    except ValidationError:
        return None
    return value


def read_places(payload: object) -> list[dict]:
    if not isinstance(payload, dict) or not isinstance(payload.get("places", []), list):
        raise RuntimeError("Places provider returned an invalid results list.")
    return [place for place in payload.get("places", []) if isinstance(place, dict)]


def location_matches(place: dict, location: str) -> bool:
    components = place.get("addressComponents")
    types = place.get("types")
    if not isinstance(components, list) or not isinstance(types, list):
        return False

    def names(kind: str) -> set[str]:
        return {
            value.strip().casefold()
            for component in components
            if isinstance(component, dict) and isinstance(component.get("types"), list)
            and kind in component["types"]
            for value in (component.get("longText"), component.get("shortText"))
            if isinstance(value, str)
        }

    if "us" not in names("country"):
        return False
    if re.fullmatch(r"[0-9]{5}", location):
        return "postal_code" in types and location in names("postal_code")
    city, state = (part.strip().casefold() for part in location.split(",", 1))
    return (
        "locality" in types
        and city in names("locality")
        and state in names("administrative_area_level_1")
    )


@dataclass
class ShopFinderService:
    api_key: str

    def search(self, location: str, service: str, make: str = "", radius_miles: int = 50) -> list[dict]:
        """Return the provider's listings, not fabricated or locally hardcoded shops."""
        if not self.api_key:
            raise ValueError("Shop search is not configured. Set GARAGEIQ_GOOGLE_PLACES_API_KEY.")
        location = location.strip()
        if not re.fullmatch(r"[0-9]{5}|[^,]+,\s*[^,]+", location) or not all(
            part.strip() for part in location.split(",")
        ):
            raise InvalidSearchLocation("Enter a 5-digit US ZIP code or city and state (Detroit, MI).")
        term = SERVICE_TERMS[service]
        specialization = f" specializing in {make.strip()} vehicles" if make.strip() else ""
        query = f"{term}{specialization} near {location.strip()}, USA"
        try:
            with httpx.Client(timeout=12.0) as client:
                origin = client.post(
                    PLACES_URL,
                    headers={"X-Goog-Api-Key": self.api_key, "X-Goog-FieldMask": ORIGIN_FIELDS},
                    json={"textQuery": f"{location}, USA", "pageSize": 5, "regionCode": "US"},
                )
                origin.raise_for_status()
                matches = [
                    place for place in read_places(origin.json())
                    if location_matches(place, location) and valid_coordinates(place.get("location"))
                ]
                if not matches:
                    raise InvalidSearchLocation("Location not found. Enter a valid US ZIP code or city and state.")
                center = matches[0]["location"]

                places = []
                request = {"textQuery": query, "pageSize": 20, "regionCode": "US"}
                for _ in range(3):
                    response = client.post(
                        PLACES_URL,
                        headers={
                            "X-Goog-Api-Key": self.api_key,
                            "X-Goog-FieldMask": FIELD_MASK,
                            "Content-Type": "application/json",
                        },
                        json=request,
                    )
                    response.raise_for_status()
                    payload = response.json()
                    places.extend(read_places(payload))
                    token = payload.get("nextPageToken")
                    if not token:
                        break
                    if not isinstance(token, str):
                        raise RuntimeError("Places provider returned an invalid page token.")
                    request = {**request, "pageToken": token}
        except InvalidSearchLocation:
            raise
        except (httpx.HTTPError, ValueError) as exc:
            raise RuntimeError("Places provider could not complete the search.") from exc

        shops = []
        seen_ids = set()
        for place in places:
            point = place.get("location")
            if not valid_coordinates(point):
                continue
            miles = distance_miles(center, point)
            if miles > radius_miles:
                continue
            place_id = place.get("id", "")
            display_name = place.get("displayName")
            name = display_name.get("text", "") if isinstance(display_name, dict) else ""
            address = place.get("formattedAddress", "")
            if not all(isinstance(value, str) and value.strip() for value in (place_id, name, address)):
                continue
            if place_id in seen_ids:
                continue
            seen_ids.add(place_id)
            directions = (
                "https://www.google.com/maps/dir/?api=1&destination="
                + quote(address, safe="")
                + "&destination_place_id=" + quote(place_id, safe="")
            )
            rating = place.get("rating")
            phone = place.get("nationalPhoneNumber")
            website = place.get("websiteUri")
            maps_url = place.get("googleMapsUri")
            shops.append({
                "id": place_id,
                "distance_miles": miles,
                "name": name,
                "address": address,
                "rating": rating if type(rating) in (int, float) and 0 <= rating <= 5 else None,
                "phone": phone if isinstance(phone, str) else None,
                "website": valid_url(website),
                "maps_url": valid_url(maps_url),
                "directions_url": directions,
            })
        return sorted(shops, key=lambda shop: shop["distance_miles"])
