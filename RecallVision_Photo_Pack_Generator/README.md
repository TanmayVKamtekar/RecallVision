# RecallVision Photo Pack Generator

This toolkit creates three separate ZIP archives from image files hosted on Wikimedia Commons:

- `RecallVision_Bikes_Photos.zip`
- `RecallVision_Animals_Photos.zip`
- `RecallVision_Travel_Places_Photos.zip`

The script targets 100 distinct images per category. Each ZIP includes an `ATTRIBUTION.csv` with image title, source page, creator and license details.

## Requirements

- Python 3.9 or newer
- Internet connection
- No third-party Python packages required

Check Python:

```bash
python --version
```

## Run on Windows

1. Extract this toolkit ZIP.
2. Open PowerShell in the extracted folder.
3. Run:

```powershell
python generate_photo_packs.py
```

If `python` is not recognized, try:

```powershell
py generate_photo_packs.py
```

## Run on macOS / Linux

```bash
python3 generate_photo_packs.py
```

The script downloads images and creates the three ZIP files in the same folder where you run it.

## Important notes

- The script uses Wikimedia Commons search and downloads available image thumbnails/originals.
- Wikimedia Commons search results and network availability can vary. The script reports the actual count; it does not falsely label a partial pack as 100 images.
- Some image files may be skipped if they cannot be downloaded or are too small.
- Each pack contains attribution information. Review the individual license and attribution requirements before using images publicly or commercially.
- These are real images from Wikimedia Commons, not AI-generated images.
- The photos are not guaranteed to be all motorcycles of a specific make/model, a single animal species, or one travel country.
