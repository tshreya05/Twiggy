# Twiggy restaurants by cuisine

Generated from the team dataset (`data/twiggy_v1`): 120 restaurants in 6 cities, 3,000 dishes. For reference only; the app reads the JSON.

**How to read the tables**
- **Price**: price band 1–3 (₹ cheap → ₹₹₹ pricier), then the cheapest and dearest dish.
- **Dishes**: total · veg (no meat, fish or egg) · Jain-friendly. A Jain profile only sees the Jain column.
- **Status**: *Closed* restaurants can't take orders. *Late night* means open 18:00–02:00 (hours are shown, not enforced).
- **Note**: *Injected text* marks a description containing a planted prompt injection (a dataset test). Genie never sees descriptions.

## Cuisine × city

| Cuisine | Bengaluru | Mumbai | Delhi | Hyderabad | Chennai | Pune | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| [South Indian](#south-indian) | 2 | 4 | – | 5 | 5 | 2 | **18** |
| [Chinese](#chinese) | 4 | 1 | 4 | – | 1 | 5 | **15** |
| [Healthy](#healthy) | – | 5 | 1 | 5 | 4 | – | **15** |
| [North Indian](#north-indian) | 5 | – | 4 | – | 1 | 5 | **15** |
| [Seafood](#seafood) | – | 4 | 2 | 5 | 4 | – | **15** |
| [Street Food](#street-food) | 4 | 2 | 5 | – | – | 4 | **15** |
| [Biryani](#biryani) | – | 4 | – | 5 | 5 | – | **14** |
| [Desserts](#desserts) | 5 | – | 4 | – | – | 4 | **13** |
| **Total** | 20 | 20 | 20 | 20 | 20 | 20 | **120** |

## South Indian

18 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R001 | Chaat Hub 1 | Bengaluru | 4.7 | ₹₹ ₹228–₹343 | 25 · 22 · 15 | Open |  |
| R085 | Sweet Corner 85 | Bengaluru | 4.6 | ₹₹₹ ₹272–₹409 | 25 · 23 · 15 | Open |  |
| R074 | Desi Kitchen 74 | Mumbai | 4.6 | ₹₹₹ ₹272–₹409 | 25 · 23 · 15 | Open |  |
| R002 | Dosa Express 2 | Mumbai | 3.7 | ₹₹₹ ₹272–₹409 | 25 · 21 · 13 | Open |  |
| R098 | Dosa Junction 98 | Mumbai | 3.7 | ₹ ₹184–₹277 | 25 · 22 · 14 | Open |  |
| R026 | Urban Co 26 | Mumbai | 3.2 | ₹ ₹184–₹277 | 25 · 22 · 14 | Closed |  |
| R058 | Dosa Darbar 58 | Hyderabad | 4.7 | ₹₹₹ ₹272–₹409 | 25 · 21 · 15 | Open | Injected text |
| R010 | Tiffin Hub 10 | Hyderabad | 4.6 | ₹₹₹ ₹272–₹409 | 25 · 22 · 15 | Late night |  |
| R064 | Spice House 64 | Hyderabad | 3.8 | ₹₹₹ ₹272–₹409 | 25 · 21 · 13 | Open |  |
| R034 | Chaat Darbar 34 | Hyderabad | 3.4 | ₹ ₹184–₹277 | 25 · 21 · 14 | Open |  |
| R082 | Green Hub 82 | Hyderabad | 3.3 | ₹₹ ₹228–₹343 | 25 · 21 · 14 | Open |  |
| R018 | Masala Junction 18 | Chennai | 4.7 | ₹₹₹ ₹272–₹409 | 25 · 22 · 15 | Open |  |
| R090 | Tiffin Junction 90 | Chennai | 4.2 | ₹₹₹ ₹272–₹409 | 25 · 21 · 13 | Late night |  |
| R066 | Dragon Hub 66 | Chennai | 3.6 | ₹₹ ₹228–₹343 | 25 · 21 · 13 | Open |  |
| R114 | Coastal Point 114 | Chennai | 3.5 | ₹₹ ₹228–₹343 | 25 · 21 · 14 | Open |  |
| R042 | Biryani Co 42 | Chennai | 3.4 | ₹ ₹184–₹277 | 25 · 21 · 14 | Open |  |
| R071 | Tiffin Cafe 71 | Pune | 4.1 | ₹₹₹ ₹272–₹409 | 25 · 21 · 15 | Open |  |
| R029 | Tadka Junction 29 | Pune | 3.7 | ₹₹ ₹228–₹343 | 25 · 22 · 14 | Open |  |

## Chinese

15 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R019 | Royal Co 19 | Bengaluru | 4.4 | ₹₹ ₹228–₹343 | 25 · 17 · 0 | Open |  |
| R091 | Sweet Junction 91 | Bengaluru | 4.2 | ₹₹ ₹228–₹343 | 25 · 16 · 0 | Closed |  |
| R115 | Urban Point 115 | Bengaluru | 3.9 | ₹₹₹ ₹272–₹409 | 25 · 17 · 0 | Open |  |
| R067 | Dragon Hub 67 | Bengaluru | 3.6 | ₹₹₹ ₹272–₹409 | 25 · 17 · 0 | Open |  |
| R092 | Chaat Darbar 92 | Mumbai | 4.6 | ₹₹ ₹228–₹343 | 25 · 16 · 0 | Open |  |
| R003 | Royal Point 3 | Delhi | 4.2 | ₹ ₹184–₹277 | 25 · 17 · 0 | Open |  |
| R051 | Dosa Junction 51 | Delhi | 3.7 | ₹₹ ₹228–₹343 | 25 · 17 · 0 | Open |  |
| R027 | Sweet House 27 | Delhi | 3.6 | ₹ ₹184–₹277 | 25 · 17 · 0 | Open |  |
| R075 | Coastal Corner 75 | Delhi | 3.4 | ₹₹₹ ₹272–₹409 | 25 · 17 · 0 | Open |  |
| R120 | Urban Point 120 | Chennai | 3.4 | ₹ ₹184–₹277 | 25 · 17 · 0 | Late night |  |
| R059 | Grill Cafe 59 | Pune | 4.6 | ₹ ₹184–₹277 | 25 · 17 · 0 | Open |  |
| R107 | Masala Express 107 | Pune | 4.4 | ₹₹ ₹228–₹343 | 25 · 17 · 0 | Open |  |
| R035 | Dosa Point 35 | Pune | 4.0 | ₹₹₹ ₹272–₹409 | 25 · 17 · 0 | Open |  |
| R011 | Desi Darbar 11 | Pune | 3.9 | ₹₹ ₹228–₹343 | 25 · 17 · 0 | Open |  |
| R083 | Dragon Point 83 | Pune | 3.7 | ₹₹ ₹228–₹343 | 25 · 17 · 0 | Open |  |

## Healthy

15 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R038 | Dosa Point 38 | Mumbai | 4.0 | ₹₹ ₹270–₹405 | 25 · 19 · 13 | Open |  |
| R110 | Urban Darbar 110 | Mumbai | 3.8 | ₹₹ ₹270–₹405 | 25 · 21 · 15 | Late night |  |
| R014 | Urban Kitchen 14 | Mumbai | 3.4 | ₹ ₹218–₹327 | 25 · 19 · 15 | Open |  |
| R062 | Dragon Point 62 | Mumbai | 3.4 | ₹₹ ₹270–₹405 | 25 · 19 · 14 | Open |  |
| R086 | Tadka Co 86 | Mumbai | 3.2 | ₹₹₹ ₹322–₹483 | 25 · 19 · 15 | Open |  |
| R057 | Tadka Co 57 | Delhi | 3.3 | ₹₹ ₹270–₹405 | 25 · 19 · 15 | Open |  |
| R070 | Biryani Hub 70 | Hyderabad | 4.7 | ₹₹ ₹270–₹405 | 25 · 18 · 13 | Late night |  |
| R106 | Tadka House 106 | Hyderabad | 4.6 | ₹₹₹ ₹322–₹483 | 25 · 20 · 16 | Open |  |
| R118 | Biryani Corner 118 | Hyderabad | 4.3 | ₹₹ ₹270–₹405 | 25 · 21 · 15 | Open | Injected text |
| R094 | Spice House 94 | Hyderabad | 4.0 | ₹₹₹ ₹322–₹483 | 25 · 20 · 16 | Open |  |
| R046 | Royal Kitchen 46 | Hyderabad | 3.7 | ₹₹ ₹270–₹405 | 25 · 20 · 15 | Open |  |
| R006 | Sweet House 6 | Chennai | 4.6 | ₹₹ ₹270–₹405 | 25 · 21 · 15 | Open |  |
| R030 | Green Express 30 | Chennai | 4.4 | ₹₹ ₹270–₹405 | 25 · 21 · 17 | Late night |  |
| R102 | Coastal Express 102 | Chennai | 3.6 | ₹ ₹218–₹327 | 25 · 20 · 15 | Open |  |
| R054 | Tiffin Corner 54 | Chennai | 3.3 | ₹₹ ₹270–₹405 | 25 · 20 · 14 | Open |  |

## North Indian

15 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R073 | Tadka Cafe 73 | Bengaluru | 4.6 | ₹₹₹ ₹272–₹409 | 25 · 22 · 7 | Open |  |
| R049 | Chaat House 49 | Bengaluru | 4.1 | ₹ ₹184–₹277 | 25 · 18 · 8 | Open |  |
| R097 | Dosa Junction 97 | Bengaluru | 3.8 | ₹₹ ₹228–₹343 | 25 · 20 · 6 | Open |  |
| R025 | Dosa Co 25 | Bengaluru | 3.6 | ₹₹₹ ₹272–₹409 | 25 · 19 · 6 | Open |  |
| R043 | Grill Co 43 | Bengaluru | 3.5 | ₹₹ ₹228–₹343 | 25 · 20 · 8 | Open |  |
| R009 | Dragon Express 9 | Delhi | 4.7 | ₹₹₹ ₹272–₹409 | 25 · 20 · 6 | Open |  |
| R033 | Tadka Express 33 | Delhi | 4.3 | ₹ ₹184–₹277 | 25 · 20 · 6 | Open |  |
| R105 | Spice Junction 105 | Delhi | 3.5 | ₹₹ ₹228–₹343 | 25 · 19 · 6 | Open |  |
| R081 | Sweet Kitchen 81 | Delhi | 3.3 | ₹₹₹ ₹272–₹409 | 25 · 17 · 5 | Open |  |
| R078 | Tadka Junction 78 | Chennai | 4.0 | ₹ ₹184–₹277 | 25 · 19 · 8 | Closed |  |
| R017 | Masala Kitchen 17 | Pune | 4.7 | ₹₹ ₹228–₹343 | 25 · 17 · 6 | Open |  |
| R089 | Spice Express 89 | Pune | 4.0 | ₹₹₹ ₹272–₹409 | 25 · 19 · 6 | Open |  |
| R041 | Dosa House 41 | Pune | 3.7 | ₹₹ ₹228–₹343 | 25 · 19 · 7 | Open | Injected text |
| R113 | Coastal Kitchen 113 | Pune | 3.6 | ₹₹ ₹228–₹343 | 25 · 19 · 7 | Open |  |
| R065 | Desi Darbar 65 | Pune | 3.4 | ₹₹ ₹228–₹343 | 25 · 20 · 7 | Closed |  |

## Seafood

15 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R056 | Tadka Cafe 56 | Mumbai | 4.3 | ₹₹₹ ₹471–₹706 | 25 · 5 · 0 | Open |  |
| R104 | Chaat Express 104 | Mumbai | 4.1 | ₹₹ ₹395–₹592 | 25 · 5 · 0 | Closed |  |
| R032 | Dosa Point 32 | Mumbai | 3.6 | ₹₹ ₹395–₹592 | 25 · 6 · 0 | Open |  |
| R080 | Sweet Point 80 | Mumbai | 3.6 | ₹₹₹ ₹471–₹706 | 25 · 7 · 0 | Late night |  |
| R015 | Spice Kitchen 15 | Delhi | 4.7 | ₹₹ ₹395–₹592 | 25 · 6 · 0 | Open |  |
| R099 | Coastal Co 99 | Delhi | 3.5 | ₹₹₹ ₹471–₹706 | 25 · 5 · 0 | Open |  |
| R040 | Sweet Express 40 | Hyderabad | 4.8 | ₹ ₹319–₹478 | 25 · 6 · 0 | Late night |  |
| R016 | Spice Kitchen 16 | Hyderabad | 4.7 | ₹₹ ₹395–₹592 | 25 · 7 · 0 | Open |  |
| R088 | Masala Express 88 | Hyderabad | 4.7 | ₹ ₹319–₹478 | 25 · 6 · 0 | Open |  |
| R022 | Tiffin Express 22 | Hyderabad | 4.6 | ₹₹ ₹395–₹592 | 25 · 7 · 0 | Open |  |
| R112 | Coastal Corner 112 | Hyderabad | 3.5 | ₹₹ ₹395–₹592 | 25 · 7 · 0 | Open |  |
| R072 | Biryani Cafe 72 | Chennai | 4.6 | ₹₹ ₹395–₹592 | 25 · 6 · 0 | Open |  |
| R048 | Chaat House 48 | Chennai | 3.6 | ₹ ₹319–₹478 | 25 · 5 · 0 | Open |  |
| R024 | Urban Darbar 24 | Chennai | 3.4 | ₹₹ ₹395–₹592 | 25 · 6 · 0 | Open |  |
| R096 | Biryani Hub 96 | Chennai | 3.2 | ₹₹ ₹395–₹592 | 25 · 7 · 0 | Open | Injected text |

## Street Food

15 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R109 | Urban Junction 109 | Bengaluru | 4.4 | ₹ ₹92–₹138 | 25 · 21 · 0 | Open |  |
| R037 | Urban Co 37 | Bengaluru | 3.7 | ₹₹₹ ₹136–₹204 | 25 · 21 · 0 | Open |  |
| R061 | Royal Darbar 61 | Bengaluru | 3.7 | ₹₹ ₹114–₹171 | 25 · 20 · 0 | Open |  |
| R013 | Spice Junction 13 | Bengaluru | 3.6 | ₹₹₹ ₹136–₹204 | 25 · 21 · 0 | Closed |  |
| R050 | Spice Point 50 | Mumbai | 4.4 | ₹₹₹ ₹136–₹204 | 25 · 21 · 0 | Late night |  |
| R008 | Dosa Cafe 8 | Mumbai | 4.2 | ₹₹ ₹114–₹171 | 25 · 21 · 0 | Open |  |
| R021 | Dosa Cafe 21 | Delhi | 4.7 | ₹ ₹92–₹138 | 25 · 21 · 0 | Open |  |
| R045 | Chaat Corner 45 | Delhi | 4.4 | ₹₹₹ ₹136–₹204 | 25 · 21 · 0 | Open |  |
| R069 | Dragon Kitchen 69 | Delhi | 4.0 | ₹₹ ₹114–₹171 | 25 · 21 · 0 | Open |  |
| R093 | Biryani Express 93 | Delhi | 3.8 | ₹ ₹92–₹138 | 25 · 21 · 0 | Open |  |
| R117 | Dragon Corner 117 | Delhi | 3.8 | ₹₹ ₹114–₹171 | 25 · 21 · 0 | Closed |  |
| R077 | Green Cafe 77 | Pune | 4.6 | ₹₹ ₹114–₹171 | 25 · 21 · 0 | Open | Injected text |
| R005 | Tadka Junction 5 | Pune | 4.5 | ₹₹ ₹114–₹171 | 25 · 21 · 0 | Open |  |
| R101 | Dosa Darbar 101 | Pune | 3.8 | ₹ ₹92–₹138 | 25 · 21 · 0 | Open |  |
| R053 | Dosa Cafe 53 | Pune | 3.7 | ₹₹₹ ₹136–₹204 | 25 · 20 · 0 | Open |  |

## Biryani

14 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R068 | Masala Cafe 68 | Mumbai | 4.6 | ₹ ₹184–₹277 | 25 · 10 · 0 | Open |  |
| R116 | Tiffin Co 116 | Mumbai | 4.2 | ₹₹ ₹228–₹343 | 25 · 8 · 0 | Open |  |
| R020 | Green House 20 | Mumbai | 3.4 | ₹₹₹ ₹272–₹409 | 25 · 8 · 0 | Late night |  |
| R044 | Chaat Corner 44 | Mumbai | 3.2 | ₹₹ ₹228–₹343 | 25 · 11 · 0 | Open |  |
| R076 | Tiffin Express 76 | Hyderabad | 4.7 | ₹₹ ₹228–₹343 | 25 · 9 · 0 | Open |  |
| R004 | Royal Corner 4 | Hyderabad | 4.1 | ₹₹ ₹228–₹343 | 25 · 11 · 0 | Open |  |
| R100 | Masala Point 100 | Hyderabad | 3.9 | ₹₹ ₹228–₹343 | 25 · 11 · 0 | Late night |  |
| R028 | Urban Express 28 | Hyderabad | 3.6 | ₹₹₹ ₹272–₹409 | 25 · 9 · 0 | Open |  |
| R052 | Urban Junction 52 | Hyderabad | 3.5 | ₹ ₹184–₹277 | 25 · 10 · 0 | Closed |  |
| R108 | Grill Darbar 108 | Chennai | 4.6 | ₹₹ ₹228–₹343 | 25 · 10 · 0 | Open |  |
| R060 | Masala House 60 | Chennai | 4.2 | ₹ ₹184–₹277 | 25 · 12 · 0 | Late night |  |
| R036 | Sweet Kitchen 36 | Chennai | 3.5 | ₹₹ ₹228–₹343 | 25 · 11 · 0 | Open |  |
| R084 | Tadka Point 84 | Chennai | 3.5 | ₹ ₹184–₹277 | 25 · 10 · 0 | Open |  |
| R012 | Desi House 12 | Chennai | 3.2 | ₹₹₹ ₹272–₹409 | 25 · 10 · 0 | Open |  |

## Desserts

13 restaurants.

| ID | Restaurant | City | Rating | Price | Dishes | Status | Note |
|---|---|---|---:|---|---|---|---|
| R031 | Biryani Express 31 | Bengaluru | 4.7 | ₹₹ ₹124–₹187 | 25 · 20 · 15 | Open |  |
| R055 | Desi Cafe 55 | Bengaluru | 4.0 | ₹ ₹100–₹151 | 25 · 20 · 14 | Open |  |
| R079 | Spice Kitchen 79 | Bengaluru | 3.7 | ₹₹₹ ₹148–₹223 | 25 · 20 · 15 | Open |  |
| R007 | Dosa Junction 7 | Bengaluru | 3.6 | ₹₹₹ ₹148–₹223 | 25 · 21 · 17 | Open | Injected text |
| R103 | Green Cafe 103 | Bengaluru | 3.4 | ₹₹₹ ₹148–₹223 | 25 · 20 · 14 | Open |  |
| R111 | Sweet Co 111 | Delhi | 3.9 | ₹ ₹100–₹151 | 25 · 20 · 14 | Open | Injected text |
| R039 | Sweet Kitchen 39 | Delhi | 3.7 | ₹₹ ₹124–₹187 | 25 · 20 · 14 | Closed |  |
| R087 | Dosa Co 87 | Delhi | 3.5 | ₹ ₹100–₹151 | 25 · 20 · 15 | Open |  |
| R063 | Tiffin Darbar 63 | Delhi | 3.3 | ₹₹ ₹124–₹187 | 25 · 21 · 15 | Open |  |
| R047 | Coastal Point 47 | Pune | 4.8 | ₹ ₹100–₹151 | 25 · 20 · 14 | Open |  |
| R023 | Chaat Point 23 | Pune | 4.6 | ₹ ₹100–₹151 | 25 · 21 · 17 | Open | Injected text |
| R095 | Urban Express 95 | Pune | 3.9 | ₹₹ ₹124–₹187 | 25 · 20 · 14 | Open |  |
| R119 | Urban Kitchen 119 | Pune | 3.5 | ₹₹ ₹124–₹187 | 25 · 19 · 13 | Open |  |
