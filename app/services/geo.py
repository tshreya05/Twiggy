"""Distance and ETA. The formula is documented in ARCHITECTURE.md ("ETA formula").

    distance_km  = haversine(user, restaurant) * ROAD_FACTOR
    travel_min   = ceil(distance_km / RIDER_SPEED_KMPH * 60)
    eta_min      = prep_min + travel_min + HANDOFF_MIN

prep_min is the restaurant's prep_time_min for search, and
max(restaurant prep_time_min, slowest dish prep_time_min in the cart) for a cart.
"""

import math

EARTH_RADIUS_KM = 6371.0
ROAD_FACTOR = 1.3  # roads are longer than the straight line
RIDER_SPEED_KMPH = 20.0  # average city speed for a two-wheeler
HANDOFF_MIN = 5  # pickup + drop-off

# Default delivery point per city, used when the user has no geocoded address.
CITY_CENTRES: dict[str, tuple[float, float]] = {
    "pune": (18.5204, 73.8567),
    "mumbai": (19.0760, 72.8777),
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "chennai": (13.0827, 80.2707),
}

CITY_ALIASES = {"bangalore": "Bengaluru", "bengaluru": "Bengaluru", "delhi": "Delhi", "new delhi": "Delhi",
                "delhi ncr": "Delhi", "bombay": "Mumbai", "mumbai": "Mumbai", "madras": "Chennai",
                "chennai": "Chennai", "pune": "Pune", "hyderabad": "Hyderabad"}


def normalise_city(city: str) -> str:
    c = " ".join(city.strip().split())
    return CITY_ALIASES.get(c.lower(), c)


def city_centre(city: str) -> tuple[float, float] | None:
    return CITY_CENTRES.get(normalise_city(city).lower())


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def road_distance_km(user_lat: float, user_lng: float, r_lat: float, r_lng: float) -> float:
    return haversine_km(user_lat, user_lng, r_lat, r_lng) * ROAD_FACTOR


def travel_minutes(distance_km: float) -> int:
    return math.ceil(distance_km / RIDER_SPEED_KMPH * 60)


def eta_minutes(prep_min: int, distance_km: float) -> int:
    return prep_min + travel_minutes(distance_km) + HANDOFF_MIN
