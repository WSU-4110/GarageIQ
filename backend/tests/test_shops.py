"""Mocked provider tests never spend Google Places quota."""
import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.shops import router
from app.services.shop_finder import InvalidSearchLocation, ORIGIN_FIELDS, ShopFinderService

CENTER = {"latitude": 42.4, "longitude": -83.1}


def origin_place(zip_code="48212"):
    return {
        "location": CENTER,
        "types": ["postal_code"],
        "addressComponents": [
            {"types": ["postal_code"], "longText": zip_code},
            {"types": ["country"], "shortText": "US"},
        ],
    }


def shop(place_id, latitude, longitude=-83.1):
    return {
        "id": place_id,
        "displayName": {"text": "Example Tuning"},
        "formattedAddress": "123 Main St, Detroit, MI",
        "location": {"latitude": latitude, "longitude": longitude},
        "rating": 4.5,
        "googleMapsUri": "https://maps.google.com/?q=test",
    }


def stub_provider(monkeypatch, origin, pages):
    requests = []

    class StubClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, **kwargs):
            requests.append(kwargs)
            if kwargs["headers"]["X-Goog-FieldMask"] == ORIGIN_FIELDS:
                payload = origin
            else:
                payload = pages[kwargs["json"].get("pageToken", "")]
            return httpx.Response(200, request=httpx.Request("POST", url), json=payload)

    monkeypatch.setattr("app.services.shop_finder.httpx.Client", StubClient)
    return requests


def test_provider_query_and_google_maps_directions(monkeypatch):
    requests = stub_provider(monkeypatch, {"places": [origin_place()]}, {
        "": {
            "places": [shop("far", 45.2), shop("outside", 45.4), shop("outer", 42.6)],
            "nextPageToken": "second",
        },
        "second": {
            "places": [shop("place-123", 42.41), shop("outer", 42.6)],
            "nextPageToken": "third",
        },
        "third": {"places": [shop("third-shop", 42.42)]},
    })
    finder = ShopFinderService("test-key")
    shops = finder.search("48212", "tuning", "Subaru", radius_miles=10)
    assert [item["id"] for item in shops] == ["place-123", "third-shop"]
    assert len(finder.search("48212", "tuning", "Subaru")) == 3
    wide = finder.search("48212", "tuning", "Subaru", radius_miles=200)
    assert [item["id"] for item in wide] == ["place-123", "third-shop", "outer", "far"]
    assert 190 < wide[-1]["distance_miles"] < 200
    assert "Subaru" in requests[1]["json"]["textQuery"]
    assert "48212" in requests[1]["json"]["textQuery"]
    assert requests[1]["headers"]["X-Goog-Api-Key"] == "test-key"
    assert "nextPageToken" in requests[1]["headers"]["X-Goog-FieldMask"]
    assert requests[1]["json"]["pageSize"] == 20
    assert requests[2]["json"] == {**requests[1]["json"], "pageToken": "second"}
    assert requests[3]["json"]["pageToken"] == "third"
    assert "destination_place_id=place-123" in shops[0]["directions_url"]


def test_radius_boundary(monkeypatch):
    stub_provider(monkeypatch, {"places": [origin_place()]}, {
        "": {"places": [shop("boundary", 42.5), shop("outside", 42.6)]},
    })
    # Isolate the inclusive radius comparison from floating-point rounding.
    monkeypatch.setattr("app.services.shop_finder.distance_miles",
                        lambda center, point: 50.0 if point["latitude"] == 42.5 else 50.001)
    shops = ShopFinderService("test-key").search("48212", "performance", radius_miles=50)
    assert [item["id"] for item in shops] == ["boundary"]
    assert shops[0]["distance_miles"] == 50.0


def test_invalid_provider_entries_are_skipped(monkeypatch):
    incomplete = shop("incomplete", 42.4)
    del incomplete["location"]["longitude"]
    invalid_name = shop("invalid-name", 42.4)
    invalid_name["displayName"] = None
    requests = stub_provider(monkeypatch, {"places": [origin_place()]}, {
        "": {"places": [None, {}, incomplete, invalid_name, shop("invalid-lat", 91),
                        shop("invalid-lon", 42.4, "unknown"), shop("valid", 42.4)]},
    })
    assert [item["id"] for item in ShopFinderService("test-key").search("48212", "general")] == ["valid"]
    assert len(requests) == 2


@pytest.mark.parametrize("payload", [[], {"places": None}, {"places": {"id": "test"}}])
def test_invalid_places_list_is_rejected(monkeypatch, payload):
    stub_provider(monkeypatch, {"places": [origin_place()]}, {"": payload})
    with pytest.raises(RuntimeError, match="invalid results list"):
        ShopFinderService("test-key").search("48212", "general")


def test_wrong_zip_and_missing_origin_coordinates_are_rejected(monkeypatch):
    incomplete = origin_place()
    incomplete["location"] = {"latitude": 42.4}
    requests = stub_provider(monkeypatch, {"places": [origin_place("99999"), incomplete]}, {})
    with pytest.raises(InvalidSearchLocation, match="Location not found"):
        ShopFinderService("test-key").search("48212", "general")
    assert len(requests) == 1


def test_city_requires_exact_state_and_country(monkeypatch):
    city = {
        "types": ["locality"],
        "location": CENTER,
        "addressComponents": [
            {"types": ["locality"], "longText": "Detroit"},
            {"types": ["administrative_area_level_1"], "shortText": "MI", "longText": "Michigan"},
            {"types": ["country"], "shortText": "US"},
        ],
    }
    requests = stub_provider(monkeypatch, {"places": [city]}, {"": {"places": []}})
    finder = ShopFinderService("test-key")
    assert finder.search("Detroit, MI", "general") == []
    with pytest.raises(InvalidSearchLocation):
        finder.search("Detroit, TX", "general")
    with pytest.raises(InvalidSearchLocation):
        finder.search("Detroit", "general")
    assert len(requests) == 3


def test_unconfigured_service_rejects_search_without_network():
    with pytest.raises(ValueError, match="GARAGEIQ_GOOGLE_PLACES_API_KEY"):
        ShopFinderService("").search("Detroit, MI", "performance")


@pytest.fixture
def client(monkeypatch):
    # Exercise the real shop router without starting unrelated Firebase/LLM resources.
    app = FastAPI()
    app.include_router(router)
    def verify_token(token):
        if token != "test-token":
            raise ValueError("Invalid token")
        return "user-1"

    monkeypatch.setattr("app.core.firebase.verify_id_token", verify_token)
    return TestClient(app, headers={"Authorization": "Bearer test-token"})


def test_search_endpoint_validation_and_missing_configuration(client, monkeypatch):
    assert client.get("/shops", params={"location": "x"}).status_code == 422
    assert client.get("/shops", params={"location": "48212", "service": "not-a-service"}).status_code == 422
    monkeypatch.setattr("app.api.shops.get_settings", lambda: type("Config", (), {"google_places_api_key": ""})())
    assert client.get("/shops", params={"location": "48212"}).status_code == 503


@pytest.mark.parametrize("radius,status", [(0, 422), (1, 200), (200, 200), (201, 422)])
def test_endpoint_radius_limits(client, monkeypatch, radius, status):
    received = []
    def search(self, location, service, make, radius_miles):
        received.append(radius_miles)
        return []
    monkeypatch.setattr(ShopFinderService, "search", search)
    response = client.get("/shops", params={"location": "48212", "radius_miles": radius})
    assert response.status_code == status
    assert received == ([radius] if status == 200 else [])


def test_shop_requires_authentication_even_when_dev_auth_is_disabled(client):
    assert client.get("/shops", params={"location": "48212"}, headers={"Authorization": ""}).status_code == 401
    assert client.get("/shops", params={"location": "48212"}, headers={"Authorization": "Bearer invalid"}).status_code == 401
