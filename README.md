# jobmarket — India Career & Future Market Opportunity Terminal

**Live site:** https://csy20.github.io/jobmarket/

A 100% static GitHub Pages terminal focused exclusively on **India's 2026–2035 career market**, featuring:
- **69 India career tracks** with **Fresher → Mid-Career → Senior ₹ LPA salary ladders** and an interactive **FY 2025–26 CTC → Monthly In-Hand Calculator**
- **2-mode Market Terminal**: Interactive **Quadrant Matrix** & 8-sector **India Career Market Heatmap**
- **Official Survey of India Political Map** (all 28 States & 8 UTs) with India's **7 major hiring hubs** (Bengaluru, Hyderabad, Delhi NCR, Mumbai, Pune, Chennai, Ahmedabad/GIFT City)
- **Live World Bank India 10-year macro indicators**, O\*NET 31.0 skill graphs, BLS global reference notes, side-by-side **Career Comparator**, and **Pivot & Skill-Gap Finder**

## Local Development
```bash
# 1. Refresh live data & regenerate India JSON bundles
cd pipeline && uv sync && uv run python run_pipeline.py

# 2. Preview static site locally
cd ../site && npm install && npm run build && npm run preview
```

## Automated Weekly Data Refresh & Deployment
- `.github/workflows/refresh-and-deploy.yml` automatically builds and deploys to GitHub Pages on pushes to `main`, and runs the Python ETL pipeline every Monday at 06:00 UTC (or on demand via **Actions → Run workflow**).
- *(Optional)* Add free `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in **Settings → Secrets → Actions** to enrich weekly snapshots with live Adzuna India (`in`) job counts and INR salary histograms.
