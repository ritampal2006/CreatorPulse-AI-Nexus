import base64
import csv
import io
import os
import re
import zipfile
import warnings
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

warnings.filterwarnings("ignore")
np.random.seed(42)

ALIASES = {
    "creator": "creator_id",
    "influencer_id": "creator_id",
    "video_id": "post_id",
    "post_date": "published_at",
    "date": "published_at",
    "description": "caption",
    "follower_count": "followers",
    "subscriber_count": "followers",
    "views_count": "views",
    "like_count": "likes",
    "comment_count": "comments",
    "platform_name": "platform",
    "content_category": "category",
    "followers_date": "followers_snapshot_date",
    "creator_fee": "estimated_fee",
    "campaign_fee": "estimated_fee",
    "rate": "estimated_fee",
    "price": "estimated_fee",
}

REQUIRED_COLUMNS = [
    "platform",
    "creator_id",
    "post_id",
    "published_at",
    "caption",
    "views",
    "likes",
    "comments",
    "followers",
    "followers_snapshot_date",
    "category",
]


def generate_sample_csv() -> str:
    rng = np.random.default_rng(42)
    creators = [
        ("tech_arjun", "youtube", "Tech", 320000, 3200, 94000),
        ("minimal_maya", "instagram", "Lifestyle", 185000, 1800, 58000),
        ("studio_rohan", "youtube", "Tech", 245000, 2500, 78000),
        ("fit_ananya", "instagram", "Fitness", 140000, 1450, 47000),
        ("kitchen_kabir", "youtube", "Food", 210000, 2100, 66000),
        ("design_zara", "instagram", "Design", 115000, 1200, 41000),
        ("finance_dev", "youtube", "Finance", 290000, 2900, 84000),
        ("travel_nina", "instagram", "Travel", 165000, 1600, 51000),
    ]
    templates = {
        "Tech": [
            "Desk setup tour with wireless mechanical keyboard #tech #desksetup #minimal",
            "30 days testing budget creator mics #tech #creatorgear #audiotest",
            "Why I switched my editing workflow to local AI #tech #aiworkflow #desksetup",
        ],
        "Lifestyle": [
            "Morning routine and workspace reset #minimal #productivity #desksetup",
            "Weekend capsule wardrobe essentials #minimal #slowliving #aesthetic",
            "How I organize weekly shoots #productivity #creatorgear #minimal",
        ],
        "Fitness": [
            "20 minute mobility routine for desk workers #fitness #mobility #wellness",
            "High protein meal prep for busy weeks #fitness #mealprep #wellness",
            "Strength progression after 8 weeks #fitness #training #wellness",
        ],
        "Food": [
            "15 minute weeknight ramen from scratch #food #quickrecipes #mealprep",
            "Testing affordable espresso grinders #food #coffee #creatorgear",
            "Crispy tofu bowl with chili oil #food #quickrecipes #plantbased",
        ],
        "Design": [
            "Redesigning a fintech dashboard without clutter #design #uidesign #minimal",
            "Typography pairing rules I use every day #design #uidesign #branding",
            "Figma component audit for small teams #design #uidesign #aiworkflow",
        ],
        "Finance": [
            "Index fund allocation breakdown for freelancers #finance #investing #freelance",
            "Tax checklist for independent creators #finance #freelance #productivity",
            "Emergency fund math explained simply #finance #investing #minimal",
        ],
        "Travel": [
            "48 hours in Kyoto with one carry-on #travel #minimal #kyoto",
            "Best compact camera lenses for street shots #travel #creatorgear #photography",
            "Working remotely from Lisbon cafes #travel #freelance #aiworkflow",
        ],
    }

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(REQUIRED_COLUMNS + ["estimated_fee"])
    start = pd.Timestamp("2026-10-05")
    post_id = 1001

    for week in range(9):
        for cid, plat, cat, fol, fee, base_views in creators:
            pub = start + pd.Timedelta(days=int(week * 7 + rng.integers(0, 5)))
            snap = pub - pd.Timedelta(days=2)
            caption = templates[cat][week % len(templates[cat])]
            if week >= 5 and rng.random() > 0.35:
                caption += " #aiworkflow"
            if week >= 4 and rng.random() > 0.4:
                caption += " #desksetup"

            growth = 1.0 + week * 0.03 + (rng.random() - 0.5) * 0.28
            views = int(round(base_views * growth))
            likes = int(round(views * (0.042 + rng.random() * 0.025)))
            comments = int(round(views * (0.004 + rng.random() * 0.003)))

            if week == 6 and cid == "travel_nina":
                views, likes, comments = 285000, 680, 12
            elif week == 7 and cid == "fit_ananya":
                views, likes, comments = 19000, 9800, 640
            elif week == 4 and cid == "finance_dev":
                views, likes, comments = 310000, 24000, 2900

            followers = int(round(fol * (1 + week * 0.008)))
            writer.writerow([
                plat,
                cid,
                f"post_{post_id}",
                pub.strftime("%Y-%m-%d"),
                caption,
                views,
                likes,
                comments,
                followers,
                snap.strftime("%Y-%m-%d"),
                cat,
                fee,
            ])
            post_id += 1

    return buf.getvalue()


def _col_letters_to_index(ref: str) -> int:
    letters = "".join(ch for ch in ref if ch.isalpha()).upper()
    idx = 0
    for ch in letters:
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return max(0, idx - 1)


def extract_csv_from_xlsx(file_bytes: bytes) -> str:
    """Extract first worksheet from an .xlsx file into CSV text using stdlib zipfile + ElementTree."""
    try:
        import openpyxl  # type: ignore

        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
        ws = wb.active
        buf = io.StringIO()
        writer = csv.writer(buf)
        for row in ws.iter_rows(values_only=True):
            writer.writerow([
                v.strftime("%Y-%m-%d") if isinstance(v, datetime) else ("" if v is None else v)
                for v in row
            ])
        return buf.getvalue()
    except ImportError:
        pass

    with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
        shared_strings: List[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in ss_root:
                if si.tag.endswith("}si") or si.tag == "si":
                    parts = [el.text or "" for el in si.iter() if el.tag.endswith("}t") or el.tag == "t"]
                    shared_strings.append("".join(parts))

        # Find first worksheet
        sheet_names = sorted(n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
        if not sheet_names:
            raise ValueError("No worksheet found inside Excel (.xlsx) file.")

        ws_root = ET.fromstring(zf.read(sheet_names[0]))
        rows_out: List[List[str]] = []
        max_cols = 0

        for row_el in ws_root.iter():
            if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                continue
            row_vals: Dict[int, str] = {}
            for cell in row_el:
                if not (cell.tag.endswith("}c") or cell.tag == "c"):
                    continue
                ref = cell.attrib.get("r", "")
                col_idx = _col_letters_to_index(ref) if ref else len(row_vals)
                ctype = cell.attrib.get("t", "")
                val = ""
                v_el = next((el for el in cell if el.tag.endswith("}v") or el.tag == "v"), None)

                if ctype == "s":
                    if v_el is not None and v_el.text is not None:
                        s_idx = int(v_el.text)
                        val = shared_strings[s_idx] if 0 <= s_idx < len(shared_strings) else ""
                elif ctype == "inlineStr":
                    val = "".join(el.text or "" for el in cell.iter() if el.tag.endswith("}t") or el.tag == "t")
                else:
                    if v_el is not None and v_el.text is not None:
                        val = v_el.text

                row_vals[col_idx] = val
                if col_idx + 1 > max_cols:
                    max_cols = col_idx + 1

            if row_vals:
                row_list = [row_vals.get(i, "") for i in range(max_cols)]
                rows_out.append(row_list)

        if not rows_out:
            raise ValueError("Excel worksheet is empty.")

        # Convert Excel serial dates for date columns if numeric
        headers_norm = [ALIASES.get(h.strip().lower().replace(" ", "_"), h.strip().lower().replace(" ", "_")) for h in rows_out[0]]
        date_cols = {i for i, h in enumerate(headers_norm) if h in ("published_at", "followers_snapshot_date")}
        excel_epoch = datetime(1899, 12, 30)

        for r_idx in range(1, len(rows_out)):
            while len(rows_out[r_idx]) < len(headers_norm):
                rows_out[r_idx].append("")
            for c_idx in date_cols:
                raw_v = rows_out[r_idx][c_idx].strip()
                if raw_v and re.fullmatch(r"\d+(\.\d+)?", raw_v):
                    serial = float(raw_v)
                    if 20000 <= serial <= 80000:
                        dt = excel_epoch + timedelta(days=serial)
                        rows_out[r_idx][c_idx] = dt.strftime("%Y-%m-%d")

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerows(rows_out)
        return buf.getvalue()


class CreatorPulseEngine:
    def __init__(self):
        self.filename: str = "sample_creatorpulse.csv"
        self.delimiter: str = ","
        self.original_row_count: int = 0
        self.bad_rows: List[int] = []
        self.diagnostics: Dict[str, Any] = {}
        self.df: pd.DataFrame = pd.DataFrame()
        self.creator_summary: pd.DataFrame = pd.DataFrame()
        self.trend_results: pd.DataFrame = pd.DataFrame()
        self.unique_topics: int = 0
        self.weeks_covered: int = 0
        self.model: Optional[Pipeline] = None
        self.model_metrics: Dict[str, Any] = {}
        self.anomaly_results: pd.DataFrame = pd.DataFrame()
        self.contamination: float = 0.05

    def ingest_uploaded_file(self, file_bytes: bytes, filename: str, contamination: float = 0.05) -> Dict[str, Any]:
        lower = filename.lower()
        if lower.endswith((".xlsx", ".xlsm")):
            csv_text = extract_csv_from_xlsx(file_bytes)
        elif lower.endswith(".xls"):
            raise ValueError("Legacy .xls binary format is not supported; please save as .xlsx or .csv.")
        else:
            csv_text = file_bytes.decode("utf-8-sig", errors="replace")
        return self.ingest_and_run(csv_text, filename=filename, contamination=contamination)

    def ingest_and_run(self, raw_text: str, filename: str = "uploaded.csv", contamination: float = 0.05) -> Dict[str, Any]:
        raw_text = raw_text.lstrip("\ufeff")
        self.filename = filename
        self.contamination = contamination

        try:
            dialect = csv.Sniffer().sniff(raw_text[:10000], delimiters=",;\t|")
            delimiter = dialect.delimiter
        except csv.Error:
            delimiter = ","
        self.delimiter = delimiter

        reader = csv.reader(io.StringIO(raw_text), delimiter=delimiter, strict=False)
        rows = list(reader)
        if not rows:
            raise ValueError("CSV file is empty.")

        headers = [str(h).strip().lower().replace(" ", "_") for h in rows[0]]
        headers = [ALIASES.get(h, h) for h in headers]

        if len(headers) != len(set(headers)):
            raise ValueError("Duplicate column names detected after normalization.")

        missing = [c for c in REQUIRED_COLUMNS if c not in headers]
        if missing:
            raise ValueError(f"Missing required columns: {', '.join(missing)}")

        fixed_rows = []
        bad_rows = []
        for line_number, row in enumerate(rows[1:], start=2):
            if not row or all(str(x).strip() == "" for x in row):
                continue
            if len(row) > len(headers):
                caption_index = headers.index("caption")
                trailing = len(headers) - caption_index - 1
                caption_end = len(row) - trailing
                row = row[:caption_index] + [",".join(row[caption_index:caption_end])] + row[caption_end:]
            if len(row) < len(headers):
                row = row + [""] * (len(headers) - len(row))
            if len(row) != len(headers):
                bad_rows.append(line_number)
                continue
            fixed_rows.append(row)

        if not fixed_rows:
            raise ValueError("No readable records found in CSV.")

        df = pd.DataFrame(fixed_rows, columns=headers)
        self.original_row_count = len(df)
        self.bad_rows = bad_rows

        # Phase 2: Cleaning & validation
        for col in ["platform", "creator_id", "post_id", "caption", "category"]:
            df[col] = df[col].fillna("").astype(str).str.strip()

        df["platform"] = df["platform"].str.lower().replace({
            "ig": "instagram",
            "instagram reels": "instagram",
            "yt": "youtube",
            "youtube shorts": "youtube",
        })

        df["published_at"] = pd.to_datetime(df["published_at"], errors="coerce")
        df["followers_snapshot_date"] = pd.to_datetime(df["followers_snapshot_date"], errors="coerce")

        numeric_cols = ["views", "likes", "comments", "followers"]
        if "estimated_fee" in df.columns:
            numeric_cols.append("estimated_fee")
        for col in numeric_cols:
            df[col] = pd.to_numeric(df[col], errors="coerce")

        invalid_date = df["published_at"].isna()
        invalid_creator = df["creator_id"].eq("")
        invalid_post = df["post_id"].eq("")
        invalid_views = df["views"].isna()

        self.diagnostics = {
            "invalidDate": int(invalid_date.sum()),
            "invalidCreator": int(invalid_creator.sum()),
            "invalidPost": int(invalid_post.sum()),
            "invalidViews": int(invalid_views.sum()),
        }

        df = df[(~invalid_date) & (~invalid_creator) & (~invalid_post) & (~invalid_views)].copy()
        if df.empty:
            raise ValueError("No valid rows remain after cleaning.")

        for col in numeric_cols:
            df.loc[df[col] < 0, col] = np.nan

        df["followers_verified_for_post"] = (
            df["followers"].notna()
            & (df["followers"] > 0)
            & df["followers_snapshot_date"].notna()
            & (df["followers_snapshot_date"] <= df["published_at"])
        )
        df["verified_followers"] = np.where(df["followers_verified_for_post"], df["followers"], np.nan)

        df["engagement_rate"] = np.nan
        valid_eng = (
            df["likes"].notna()
            & df["comments"].notna()
            & df["verified_followers"].notna()
            & (df["verified_followers"] > 0)
        )
        df.loc[valid_eng, "engagement_rate"] = (
            (df.loc[valid_eng, "likes"] + df.loc[valid_eng, "comments"]) / df.loc[valid_eng, "verified_followers"]
        ) * 100

        df["log_views"] = np.log1p(df["views"])
        df["weekday"] = df["published_at"].dt.dayofweek
        df["month"] = df["published_at"].dt.month
        df["week"] = df["published_at"].dt.to_period("W").astype(str)
        df["week_start"] = df["published_at"].dt.to_period("W").dt.start_time.dt.strftime("%Y-%m-%d")
        df["category"] = df["category"].replace("", "Unknown")
        df["platform"] = df["platform"].replace("", "unknown")

        self.df = df
        self.diagnostics.update({
            "validRecords": int(len(df)),
            "uniqueCreators": int(df["creator_id"].nunique()),
            "verifiedFollowerRecords": int(df["followers_verified_for_post"].sum()),
        })

        self._compute_creator_summary()
        self._compute_trend_scout()
        self._train_ml_model()
        self.compute_anomalies(contamination)

        return self.get_state_payload()

    def _compute_creator_summary(self):
        df = self.df
        agg_spec = {
            "platform": ("platform", "last"),
            "category": ("category", "last"),
            "total_posts": ("post_id", "nunique"),
            "average_views": ("views", "mean"),
            "median_views": ("views", "median"),
            "maximum_views": ("views", "max"),
            "average_likes": ("likes", "mean"),
            "average_comments": ("comments", "mean"),
            "average_engagement_rate": ("engagement_rate", "mean"),
            "verified_follower_records": ("followers_verified_for_post", "sum"),
            "followers": ("followers", "median"),
        }
        if "estimated_fee" in df.columns:
            agg_spec["estimated_fee"] = ("estimated_fee", "median")

        cs = df.groupby("creator_id").agg(**agg_spec).reset_index()
        cs["average_views"] = cs["average_views"].round(0)
        cs["median_views"] = cs["median_views"].round(0)
        cs["average_likes"] = cs["average_likes"].round(0)
        cs["average_comments"] = cs["average_comments"].round(0)
        cs["average_engagement_rate"] = cs["average_engagement_rate"].round(3)
        if "estimated_fee" not in cs.columns:
            cs["estimated_fee"] = np.nan
        cs = cs.sort_values("average_views", ascending=False)
        self.creator_summary = cs

    def _compute_trend_scout(self):
        records = []
        for _, row in self.df.iterrows():
            tags = re.findall(r"#([A-Za-z0-9_]+)", str(row["caption"]).lower())
            for tag in set(tags):
                records.append({"hashtag": tag, "week_start": row["week_start"]})

        if not records:
            self.trend_results = pd.DataFrame()
            self.unique_topics = 0
            self.weeks_covered = 0
            return

        hdf = pd.DataFrame(records)
        self.unique_topics = int(hdf["hashtag"].nunique())
        self.weeks_covered = int(hdf["week_start"].nunique())

        weekly = hdf.groupby(["week_start", "hashtag"]).size().reset_index(name="post_count")
        trend_rows = []
        for tag, grp in weekly.groupby("hashtag"):
            grp = grp.sort_values("week_start")
            if len(grp) < 3:
                continue
            x = np.arange(len(grp))
            y = grp["post_count"].values.astype(float)
            slope = float(np.polyfit(x, y, 1)[0])
            rounded = round(slope, 3)
            status = "Rising" if rounded > 0.02 else ("Declining" if rounded < -0.02 else "Stable")
            trend_rows.append({
                "hashtag": tag,
                "total_posts": int(y.sum()),
                "active_weeks": int(len(grp)),
                "weekly_growth_slope": rounded,
                "trend_status": status,
            })

        tdf = pd.DataFrame(trend_rows)
        if not tdf.empty:
            tdf = tdf.sort_values(["weekly_growth_slope", "total_posts"], ascending=False)
        self.trend_results = tdf

    def _train_ml_model(self):
        df = self.df
        self.model = None
        self.model_metrics = {}
        if len(df) < 30 or df["creator_id"].nunique() < 4:
            return

        model_data = df.copy()
        model_data["model_followers"] = np.log1p(model_data["verified_followers"])
        feature_cols = ["caption", "platform", "category", "model_followers", "weekday", "month"]
        X = model_data[feature_cols].copy()
        y = np.log1p(model_data["views"].astype(float))

        splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        train_idx, test_idx = next(splitter.split(X, y, groups=model_data["creator_id"]))

        preprocessor = ColumnTransformer(transformers=[
            ("text", TfidfVectorizer(max_features=300, ngram_range=(1, 2)), "caption"),
            ("numeric", SimpleImputer(strategy="median"), ["model_followers", "weekday", "month"]),
            ("categorical", Pipeline([
                ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
                ("encoder", OneHotEncoder(handle_unknown="ignore")),
            ]), ["platform", "category"]),
        ])

        model = Pipeline([
            ("preprocessor", preprocessor),
            ("regressor", RandomForestRegressor(n_estimators=200, min_samples_leaf=2, random_state=42, n_jobs=-1)),
        ])
        model.fit(X.iloc[train_idx], y.iloc[train_idx])
        preds = model.predict(X.iloc[test_idx])
        actual = np.expm1(y.iloc[test_idx])
        predicted = np.expm1(preds)

        self.model_metrics = {
            "test_records": int(len(test_idx)),
            "test_creators": int(model_data.iloc[test_idx]["creator_id"].nunique()),
            "MAE_views": round(float(mean_absolute_error(actual, predicted)), 2),
            "R2": round(float(r2_score(actual, predicted)), 4),
        }
        model.fit(X, y)
        self.model = model

    def predict_post(self, platform: str, category: str, followers: float, weekday: int, caption: str, month: int = 11) -> int:
        if self.model is None:
            raise ValueError("ML model is not trained (requires >= 30 posts and >= 4 creators).")
        row = pd.DataFrame([{
            "caption": caption or "",
            "platform": (platform or "unknown").lower(),
            "category": category or "Unknown",
            "model_followers": float(np.log1p(max(0.0, followers))),
            "weekday": int(weekday),
            "month": int(month),
        }])
        log_pred = float(self.model.predict(row)[0])
        return max(0, int(round(float(np.expm1(log_pred)))))

    def compute_anomalies(self, contamination: float = 0.05) -> List[Dict[str, Any]]:
        self.contamination = contamination
        df = self.df
        if len(df) < 20:
            self.anomaly_results = pd.DataFrame()
            return []

        feats = pd.DataFrame({
            "log_views": np.log1p(df["views"]),
            "log_likes": np.log1p(df["likes"]),
            "log_comments": np.log1p(df["comments"]),
            "engagement_rate": df["engagement_rate"],
        })
        matrix = SimpleImputer(strategy="median").fit_transform(feats)
        detector = IsolationForest(contamination=contamination, random_state=42)
        labels = detector.fit_predict(matrix)
        scores = -detector.decision_function(matrix)

        med_eng = float(df["engagement_rate"].median()) if df["engagement_rate"].notna().any() else 0.0
        flagged = df[labels == -1].copy()
        flagged["anomaly_score"] = np.round(scores[labels == -1], 3)

        signals = []
        for _, r in flagged.iterrows():
            v = float(r["views"]) if pd.notna(r["views"]) else 0.0
            lk = float(r["likes"]) if pd.notna(r["likes"]) else 0.0
            ratio = lk / v if v > 0 else 0.0
            eng = float(r["engagement_rate"]) if pd.notna(r["engagement_rate"]) else 0.0
            if v > 150000 and ratio < 0.01:
                signals.append("Low like-to-view ratio (<1%)")
            elif ratio > 0.2:
                signals.append("Unusually high like-to-view spike")
            elif eng > med_eng * 2.2:
                signals.append("Elevated engagement rate")
            else:
                signals.append("Multi-metric statistical outlier")

        flagged["signal"] = signals
        flagged["anomaly_status"] = "Flagged for review"
        flagged["review_state"] = "Flagged"
        flagged = flagged.sort_values("anomaly_score", ascending=False)
        self.anomaly_results = flagged
        return self._df_to_records(flagged[[
            "platform", "creator_id", "post_id", "published_at", "views", "likes", "comments",
            "engagement_rate", "anomaly_score", "signal", "anomaly_status", "review_state"
        ]])

    def optimize_budget(self, budget: float, platform: str = "all") -> Dict[str, Any]:
        cs = self.creator_summary.copy()
        cs = cs[cs["estimated_fee"].notna() & (cs["estimated_fee"] > 0)]
        if platform != "all":
            cs = cs[cs["platform"] == platform]

        cs["expected_views_proxy"] = cs["median_views"]
        cs["views_per_budget_unit"] = cs["expected_views_proxy"] / cs["estimated_fee"]
        cs = cs.sort_values("views_per_budget_unit", ascending=False)

        selected = []
        remaining = float(budget)
        for _, row in cs.iterrows():
            fee = float(row["estimated_fee"])
            if fee <= remaining:
                item = self._clean_record(row.to_dict())
                item["allocation"] = fee
                selected.append(item)
                remaining -= fee

        return {
            "candidates": self._df_to_records(cs),
            "selected": selected,
            "plannedSpending": sum(c["allocation"] for c in selected),
            "remainingBudget": round(remaining, 2),
        }

    def run_what_if(self, action: str, target_creator: str, replacement_creator: Optional[str] = None) -> List[Dict[str, Any]]:
        cs = self.creator_summary
        roster = cs[cs["creator_id"] != target_creator].copy()
        if action == "replace" and replacement_creator and replacement_creator != target_creator:
            rep = cs[cs["creator_id"] == replacement_creator]
            if not rep.empty:
                roster = pd.concat([roster, rep], ignore_index=True)
        return self._df_to_records(roster)

    def build_reports_zip(self) -> bytes:
        buf = io.BytesIO()
        quality_txt = "\n".join([
            "CREATORPULSE DATA QUALITY REPORT (PYTHON ENGINE)",
            f"Uploaded file: {self.filename}",
            f"Original records: {self.original_row_count}",
            f"Valid records: {len(self.df)}",
            f"Unique creators: {self.df['creator_id'].nunique()}",
            f"Verified follower snapshots: {int(self.df['followers_verified_for_post'].sum())}",
            f"ML model trained: {bool(self.model_metrics)}",
        ])

        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("cleaned_posts.csv", self.df.to_csv(index=False))
            zf.writestr("creator_performance.csv", self.creator_summary.to_csv(index=False))
            if not self.trend_results.empty:
                zf.writestr("trend_report.csv", self.trend_results.to_csv(index=False))
            if not self.anomaly_results.empty:
                zf.writestr("anomaly_report.csv", self.anomaly_results.to_csv(index=False))
            if self.model_metrics:
                zf.writestr("model_evaluation.csv", pd.DataFrame([self.model_metrics]).to_csv(index=False))
            zf.writestr("data_quality_report.txt", quality_txt)
        return buf.getvalue()

    @staticmethod
    def _clean_record(rec: Dict[str, Any]) -> Dict[str, Any]:
        out = {}
        for k, v in rec.items():
            if isinstance(v, pd.Timestamp):
                out[k] = v.strftime("%Y-%m-%d")
            elif isinstance(v, (np.integer,)):
                out[k] = int(v)
            elif isinstance(v, (np.floating, float)):
                out[k] = None if np.isnan(v) else float(v)
            elif isinstance(v, (np.bool_, bool)):
                out[k] = bool(v)
            elif pd.isna(v):
                out[k] = None
            else:
                out[k] = v
        return out

    def _df_to_records(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        if df.empty:
            return []
        return [self._clean_record(r) for r in df.to_dict(orient="records")]

    def get_state_payload(self) -> Dict[str, Any]:
        posts_out = self.df.copy()
        posts_out["published_at"] = posts_out["published_at"].dt.strftime("%Y-%m-%d")
        posts_out["followers_snapshot_date"] = posts_out["followers_snapshot_date"].dt.strftime("%Y-%m-%d").fillna("")

        anomalies = []
        if not self.anomaly_results.empty:
            anomalies = self._df_to_records(self.anomaly_results[[
                "platform", "creator_id", "post_id", "published_at", "views", "likes", "comments",
                "engagement_rate", "anomaly_score", "signal", "anomaly_status", "review_state"
            ]])

        return {
            "engine": "python-sklearn",
            "filename": self.filename,
            "delimiter": self.delimiter,
            "originalRowCount": self.original_row_count,
            "badRows": self.bad_rows,
            "diagnostics": self.diagnostics,
            "posts": self._df_to_records(posts_out),
            "creatorSummary": self._df_to_records(self.creator_summary),
            "trendData": {
                "trends": self._df_to_records(self.trend_results),
                "uniqueTopics": self.unique_topics,
                "weeksCovered": self.weeks_covered,
            },
            "mlModel": {
                "trained": self.model is not None,
                "metrics": self.model_metrics or None,
            },
            "anomalies": anomalies,
        }
