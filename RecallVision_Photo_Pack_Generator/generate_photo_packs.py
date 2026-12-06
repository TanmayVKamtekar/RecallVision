
#!/usr/bin/env python3
"""
RecallVision Photo Pack Generator

Downloads up to 100 distinct images per category from Wikimedia Commons:
- Bikes
- Animals
- Travel Places

Each ZIP includes ATTRIBUTION.csv.
Existing valid images are retained so interrupted downloads can resume.

Run:
    py generate_photo_packs.py
"""

import csv
import json
import re
import time
import zipfile
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

API = "https://commons.wikimedia.org/w/api.php"

USER_AGENT = (
    "RecallVisionPhotoPackGenerator/1.1 "
    "(educational project; Python urllib)"
)

TARGET = 100
MAX_RETRIES = 4
OUT = Path("RecallVision_Photo_Packs")

PER_CATEGORY = {
    "Bikes": [
        "motorcycle",
        "motorcycle sport bike",
        "motorcycle touring",
        "motorcycle adventure",
        "motorcycle classic",
    ],
    "Animals": [
        "wild animals",
        "mammals wildlife",
        "birds wildlife",
        "reptiles wildlife",
        "marine animals",
    ],
    "Travel_Places": [
        "tourist attractions",
        "landscape travel",
        "beaches",
        "mountains travel",
        "historic city landmarks",
    ],
}


def fetch_url(url, timeout=45):
    """Fetch a URL with User-Agent and retry temporary failures."""

    for attempt in range(MAX_RETRIES):
        request = Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "*/*",
            },
        )

        try:
            with urlopen(request, timeout=timeout) as response:
                return response.read()

        except HTTPError as exc:
            # Retry rate limits and temporary server errors.
            if exc.code not in (429, 500, 502, 503, 504):
                raise

            if attempt == MAX_RETRIES - 1:
                raise

            retry_after = exc.headers.get("Retry-After")

            try:
                delay = int(retry_after) if retry_after else 2 ** attempt
            except ValueError:
                delay = 2 ** attempt

            print(f"Temporary HTTP {exc.code}. Retrying in {delay}s...")
            time.sleep(delay)

        except (URLError, TimeoutError, ConnectionError) as exc:
            if attempt == MAX_RETRIES - 1:
                raise

            delay = 2 ** attempt
            print(f"Network error: {exc}. Retrying in {delay}s...")
            time.sleep(delay)

    raise RuntimeError("Request failed after all retries.")


def api_get(params):
    """Request and decode Wikimedia API JSON."""

    query = {
        "format": "json",
        "formatversion": 2,
        **params,
    }

    url = API + "?" + urlencode(query)
    response = fetch_url(url)

    data = json.loads(response.decode("utf-8"))

    if "error" in data:
        raise RuntimeError(
            data["error"].get("info", "Wikimedia API error")
        )

    return data


def clean_name(value):
    """Create a filesystem-safe filename."""

    value = re.sub(r"[^A-Za-z0-9._-]+", "_", value.strip())
    return value[:100].strip("._") or "image"


def search_files(term, seen):
    """Search Wikimedia Commons for unique bitmap images."""

    results = []
    continuation = None

    while len(results) < TARGET * 3:
        params = {
            "action": "query",
            "generator": "search",
            "gsrsearch": f"filetype:bitmap {term}",
            "gsrnamespace": 6,
            "gsrlimit": 50,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiurlwidth": 1400,
        }

        if continuation:
            params.update(continuation)

        data = api_get(params)

        pages = data.get("query", {}).get("pages", [])

        for page in pages:
            title = page.get("title", "")

            if not title or title in seen:
                continue

            infos = page.get("imageinfo") or []

            if not infos:
                continue

            info = infos[0]
            image_url = info.get("thumburl") or info.get("url")

            if not image_url:
                continue

            extension = Path(urlparse(image_url).path).suffix.lower()

            if extension not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue

            metadata = info.get("extmetadata", {})

            results.append({
                "title": title,
                "url": image_url,
                "source_page": info.get("descriptionurl", ""),
                "artist": metadata.get("Artist", {}).get("value", ""),
                "license": metadata.get("LicenseShortName", {}).get("value", ""),
                "license_url": metadata.get("LicenseUrl", {}).get("value", ""),
                "credit": metadata.get("Credit", {}).get("value", ""),
            })

            seen.add(title)

        continuation = data.get("continue")

        if not continuation or not pages:
            break

        time.sleep(0.25)

    return results


def download(item, destination):
    """Download an image and reject unexpectedly small files."""

    image_data = fetch_url(item["url"], timeout=60)

    if len(image_data) < 12_000:
        raise ValueError("Image file is unexpectedly small.")

    destination.write_bytes(image_data)


def load_existing_records(folder):
    """Load attribution records from an earlier run."""

    csv_path = folder / "ATTRIBUTION.csv"

    if not csv_path.exists():
        return []

    try:
        with csv_path.open("r", newline="", encoding="utf-8-sig") as file:
            records = list(csv.DictReader(file))

        return [
            record
            for record in records
            if record.get("filename")
            and (folder / record["filename"]).is_file()
        ]

    except (OSError, csv.Error):
        print(f"Could not read existing attribution file: {csv_path}")
        return []


def save_attribution(folder, records):
    """Write attribution metadata to CSV."""

    csv_path = folder / "ATTRIBUTION.csv"

    fields = [
        "filename",
        "title",
        "source_page",
        "artist",
        "license",
        "license_url",
        "credit",
    ]

    with csv_path.open(
        "w",
        newline="",
        encoding="utf-8-sig",
    ) as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        writer.writerows(records)


def create_zip(category, folder, count):
    """Create or replace a category ZIP."""

    zip_path = Path(f"RecallVision_{category}_Photos.zip")

    with zipfile.ZipFile(
        zip_path,
        "w",
        compression=zipfile.ZIP_DEFLATED,
    ) as archive:

        for file in folder.iterdir():
            if file.is_file():
                archive.write(
                    file,
                    arcname=f"{category}/{file.name}",
                )

    print(
        f"\nCreated: {zip_path.resolve()} "
        f"({count} photos)\n"
    )


def build_category(category, terms):
    """Build one category without affecting other categories."""

    print(f"\n{'=' * 55}")
    print(f"Starting category: {category}")
    print(f"{'=' * 55}\n")

    folder = OUT / category
    folder.mkdir(parents=True, exist_ok=True)

    records = load_existing_records(folder)

    # Retain previously downloaded images.
    seen = {
        record.get("title", "")
        for record in records
        if record.get("title")
    }

    print(f"Existing valid images: {len(records)}/{TARGET}")

    if len(records) >= TARGET:
        create_zip(category, folder, len(records))
        return len(records)

    candidates = []

    for term in terms:
        if len(records) + len(candidates) >= TARGET * 3:
            break

        try:
            print(f"Searching: {term}")

            results = search_files(term, seen)
            candidates.extend(results)

            print(f"Found {len(results)} new results.")

        except Exception as exc:
            print(f"Search warning ({category}, {term}): {exc}")

        time.sleep(0.5)

    for item in candidates:
        if len(records) >= TARGET:
            break

        extension = Path(urlparse(item["url"]).path).suffix.lower()

        if extension == ".jpeg":
            extension = ".jpg"

        filename = (
            f"{len(records) + 1:03d}_"
            f"{clean_name(Path(item['title']).stem)}"
            f"{extension}"
        )

        destination = folder / filename

        try:
            download(item, destination)

            item["filename"] = filename
            records.append(item)

            save_attribution(folder, records)

            print(
                f"{category}: {len(records)}/{TARGET} "
                f"- {filename}"
            )

        except Exception as exc:
            print(f"Skipped {item['title']}: {exc}")

            if destination.exists():
                destination.unlink()

        time.sleep(0.25)

    save_attribution(folder, records)

    if len(records) < TARGET:
        print(
            f"\nWARNING: {category}: downloaded "
            f"{len(records)} of {TARGET} images."
        )

    create_zip(category, folder, len(records))

    return len(records)


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    totals = {}

    for category, terms in PER_CATEGORY.items():
        try:
            totals[category] = build_category(category, terms)

        except Exception as exc:
            print(
                f"\nCATEGORY ERROR ({category}): {exc}"
            )

            folder = OUT / category
            folder.mkdir(parents=True, exist_ok=True)

            existing = load_existing_records(folder)
            save_attribution(folder, existing)

            create_zip(category, folder, len(existing))
            totals[category] = len(existing)

        # Give Wikimedia a short break between categories.
        time.sleep(1)

    print("\n" + "=" * 55)
    print("RECALLVISION PHOTO PACK GENERATION FINISHED")
    print("=" * 55)

    for category, count in totals.items():
        print(f"{category}: {count}/{TARGET}")

    print("\nZIP files are saved in:")
    print(OUT.resolve())

    print(
        "\nEach ZIP includes ATTRIBUTION.csv. "
        "Review each image's license terms before public or "
        "commercial use."
    )


if __name__ == "__main__":
    main()
