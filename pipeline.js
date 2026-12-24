// CreatorPulse AI — Complete Analytics, ML & Multi-Agent Pipeline (JS Port)

export const REQUIRED_COLUMNS = [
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
  "category"
];

const COLUMN_ALIASES = {
  creator: "creator_id",
  influencer_id: "creator_id",
  video_id: "post_id",
  post_date: "published_at",
  date: "published_at",
  description: "caption",
  follower_count: "followers",
  subscriber_count: "followers",
  views_count: "views",
  like_count: "likes",
  comment_count: "comments",
  platform_name: "platform",
  content_category: "category",
  followers_date: "followers_snapshot_date",
  creator_fee: "estimated_fee",
  campaign_fee: "estimated_fee",
  rate: "estimated_fee",
  price: "estimated_fee"
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getISOWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  // Return Monday of the week for sorting
  const monday = new Date(date);
  const diff = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - diff);
  const iso = monday.toISOString().slice(0, 10);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}|${iso}`;
}

export function generateSampleCSV() {
  const creators = [
    { id: "tech_arjun", platform: "youtube", category: "Tech", followers: 320000, fee: 3200, baseViews: 94000 },
    { id: "minimal_maya", platform: "instagram", category: "Lifestyle", followers: 185000, fee: 1800, baseViews: 58000 },
    { id: "studio_rohan", platform: "youtube", category: "Tech", followers: 245000, fee: 2500, baseViews: 78000 },
    { id: "fit_ananya", platform: "instagram", category: "Fitness", followers: 140000, fee: 1450, baseViews: 47000 },
    { id: "kitchen_kabir", platform: "youtube", category: "Food", followers: 210000, fee: 2100, baseViews: 66000 },
    { id: "design_zara", platform: "instagram", category: "Design", followers: 115000, fee: 1200, baseViews: 41000 },
    { id: "finance_dev", platform: "youtube", category: "Finance", followers: 290000, fee: 2900, baseViews: 84000 },
    { id: "travel_nina", platform: "instagram", category: "Travel", followers: 165000, fee: 1600, baseViews: 51000 }
  ];

  const captionTemplates = {
    Tech: [
      "Desk setup tour with wireless mechanical keyboard #tech #desksetup #minimal",
      "30 days testing budget creator mics #tech #creatorgear #audiotest",
      "Why I switched my editing workflow to local AI #tech #aiworkflow #desksetup"
    ],
    Lifestyle: [
      "Morning routine and workspace reset #minimal #productivity #desksetup",
      "Weekend capsule wardrobe essentials #minimal #slowliving #aesthetic",
      "How I organize weekly shoots #productivity #creatorgear #minimal"
    ],
    Fitness: [
      "20 minute mobility routine for desk workers #fitness #mobility #wellness",
      "High protein meal prep for busy weeks #fitness #mealprep #wellness",
      "Strength progression after 8 weeks #fitness #training #wellness"
    ],
    Food: [
      "15 minute weeknight ramen from scratch #food #quickrecipes #mealprep",
      "Testing affordable espresso grinders #food #coffee #creatorgear",
      "Crispy tofu bowl with chili oil #food #quickrecipes #plantbased"
    ],
    Design: [
      "Redesigning a fintech dashboard without clutter #design #uidesign #minimal",
      "Typography pairing rules I use every day #design #uidesign #branding",
      "Figma component audit for small teams #design #uidesign #aiworkflow"
    ],
    Finance: [
      "Index fund allocation breakdown for freelancers #finance #investing #freelance",
      "Tax checklist for independent creators #finance #freelance #productivity",
      "Emergency fund math explained simply #finance #investing #minimal"
    ],
    Travel: [
      "48 hours in Kyoto with one carry-on #travel #minimal #kyoto",
      "Best compact camera lenses for street shots #travel #creatorgear #photography",
      "Working remotely from Lisbon cafes #travel #freelance #aiworkflow"
    ]
  };

  const rand = mulberry32(42);
  const lines = [
    "platform,creator_id,post_id,published_at,caption,views,likes,comments,followers,followers_snapshot_date,category,estimated_fee"
  ];

  const startDate = new Date("2026-10-05T10:00:00Z");
  let postCounter = 1001;

  for (let week = 0; week < 9; week++) {
    for (const c of creators) {
      const pubDate = new Date(startDate.getTime() + (week * 7 + Math.floor(rand() * 5)) * 86400000);
      const snapDate = new Date(pubDate.getTime() - 2 * 86400000);
      const templates = captionTemplates[c.category];
      let caption = templates[week % templates.length];

      // Make #aiworkflow and #desksetup rise in later weeks, #mealprep decline
      if (week >= 5 && rand() > 0.35) {
        caption += " #aiworkflow";
      }
      if (week >= 4 && rand() > 0.4) {
        caption += " #desksetup";
      }

      const growth = 1 + week * 0.03 + (rand() - 0.5) * 0.28;
      let views = Math.round(c.baseViews * growth);
      let likes = Math.round(views * (0.042 + rand() * 0.025));
      let comments = Math.round(views * (0.004 + rand() * 0.003));

      // Inject 3 realistic anomaly cases for Anomaly Auditor
      if (week === 6 && c.id === "travel_nina") {
        views = 285000;
        likes = 680; // suspiciously low likes for huge views
        comments = 12;
      } else if (week === 7 && c.id === "fit_ananya") {
        views = 19000;
        likes = 9800; // suspiciously high like-to-view spike
        comments = 640;
      } else if (week === 4 && c.id === "finance_dev") {
        views = 310000;
        likes = 24000;
        comments = 2900;
      }

      const followers = Math.round(c.followers * (1 + week * 0.008));
      const row = [
        c.platform,
        c.id,
        `post_${postCounter++}`,
        pubDate.toISOString().slice(0, 10),
        `"${caption.replace(/"/g, '""')}"`,
        views,
        likes,
        comments,
        followers,
        snapDate.toISOString().slice(0, 10),
        c.category,
        c.fee
      ];
      lines.push(row.join(","));
    }
  }

  return lines.join("\n");
}

function detectDelimiter(sample) {
  const candidates = [",", ";", "\t", "|"];
  const firstLine = sample.split(/\r?\n/)[0] || "";
  let best = ",";
  let bestCount = 0;
  for (const d of candidates) {
    const count = firstLine.split(d).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

function parseCSVLines(text, delimiter) {
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cur);
      cur = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cur);
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    if (row.some((cell) => cell.trim() !== "")) {
      rows.push(row);
    }
  }
  return rows;
}

function median(arr) {
  const valid = arr.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!valid.length) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
}

function mean(arr) {
  const valid = arr.filter((v) => Number.isFinite(v));
  if (!valid.length) return 0;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function ingestAndCleanCSV(rawText, filename = "sample_creatorpulse.csv") {
  const cleanText = rawText.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(cleanText.slice(0, 10000));
  const rawRows = parseCSVLines(cleanText, delimiter);

  if (!rawRows.length) {
    throw new Error("CSV file is empty.");
  }

  let headers = rawRows[0].map((h) => String(h).trim().toLowerCase().replace(/\s+/g, "_"));
  headers = headers.map((h) => COLUMN_ALIASES[h] || h);

  if (new Set(headers).size !== headers.length) {
    throw new Error("Duplicate column names detected after normalization.");
  }

  const missing = REQUIRED_COLUMNS.filter((c) => !headers.includes(c));
  if (missing.length) {
    throw new Error(`Missing required columns: ${missing.join(", ")}`);
  }

  const captionIndex = headers.indexOf("caption");
  const trailingCols = headers.length - captionIndex - 1;
  const records = [];
  const badRows = [];

  for (let i = 1; i < rawRows.length; i++) {
    let row = rawRows[i];
    if (row.length > headers.length) {
      const captionEnd = row.length - trailingCols;
      row = [
        ...row.slice(0, captionIndex),
        row.slice(captionIndex, captionEnd).join(","),
        ...row.slice(captionEnd)
      ];
    }
    if (row.length < headers.length) {
      row = [...row, ...Array(headers.length - row.length).fill("")];
    }
    if (row.length !== headers.length) {
      badRows.push(i + 1);
      continue;
    }

    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    records.push(obj);
  }

  const originalRowCount = records.length;
  let invalidDate = 0;
  let invalidCreator = 0;
  let invalidPost = 0;
  let invalidViews = 0;

  const cleaned = [];

  for (const r of records) {
    let platform = String(r.platform || "").trim().toLowerCase();
    if (platform === "ig" || platform === "instagram reels") platform = "instagram";
    if (platform === "yt" || platform === "youtube shorts") platform = "youtube";
    if (!platform) platform = "unknown";

    const creatorId = String(r.creator_id || "").trim();
    const postId = String(r.post_id || "").trim();
    const caption = String(r.caption || "").trim();
    const category = String(r.category || "").trim() || "Unknown";

    const pubDate = new Date(r.published_at);
    const snapDate = new Date(r.followers_snapshot_date);

    const viewsRaw = Number(r.views);
    const likesRaw = Number(r.likes);
    const commentsRaw = Number(r.comments);
    const followersRaw = Number(r.followers);
    const feeRaw = r.estimated_fee !== undefined && r.estimated_fee !== "" ? Number(r.estimated_fee) : NaN;

    const badDate = Number.isNaN(pubDate.getTime());
    const badCreator = creatorId === "";
    const badPost = postId === "";
    const badViews = !Number.isFinite(viewsRaw);

    if (badDate) invalidDate++;
    if (badCreator) invalidCreator++;
    if (badPost) invalidPost++;
    if (badViews) invalidViews++;

    if (badDate || badCreator || badPost || badViews) continue;

    const views = viewsRaw < 0 ? NaN : viewsRaw;
    const likes = Number.isFinite(likesRaw) && likesRaw >= 0 ? likesRaw : NaN;
    const comments = Number.isFinite(commentsRaw) && commentsRaw >= 0 ? commentsRaw : NaN;
    const followers = Number.isFinite(followersRaw) && followersRaw >= 0 ? followersRaw : NaN;
    const estimatedFee = Number.isFinite(feeRaw) && feeRaw >= 0 ? feeRaw : NaN;

    const followersVerified =
      Number.isFinite(followers) &&
      followers > 0 &&
      !Number.isNaN(snapDate.getTime()) &&
      snapDate.getTime() <= pubDate.getTime();

    const verifiedFollowers = followersVerified ? followers : NaN;

    let engagementRate = NaN;
    if (
      Number.isFinite(likes) &&
      Number.isFinite(comments) &&
      Number.isFinite(verifiedFollowers) &&
      verifiedFollowers > 0
    ) {
      engagementRate = ((likes + comments) / verifiedFollowers) * 100;
    }

    const weekKey = getISOWeekKey(pubDate);
    const [weekLabel, weekStart] = weekKey.split("|");

    cleaned.push({
      platform,
      creator_id: creatorId,
      post_id: postId,
      published_at: pubDate.toISOString().slice(0, 10),
      published_ts: pubDate.getTime(),
      caption,
      views,
      likes,
      comments,
      followers,
      followers_snapshot_date: Number.isNaN(snapDate.getTime()) ? "" : snapDate.toISOString().slice(0, 10),
      category,
      estimated_fee: estimatedFee,
      followers_verified_for_post: followersVerified,
      verified_followers: verifiedFollowers,
      engagement_rate: engagementRate,
      log_views: Math.log1p(views),
      weekday: (pubDate.getDay() + 6) % 7,
      month: pubDate.getMonth() + 1,
      week: weekLabel,
      week_start: weekStart
    });
  }

  if (!cleaned.length) {
    throw new Error("No valid rows remain after cleaning.");
  }

  return {
    filename,
    delimiter,
    originalRowCount,
    badRows,
    diagnostics: {
      invalidDate,
      invalidCreator,
      invalidPost,
      invalidViews,
      validRecords: cleaned.length,
      uniqueCreators: new Set(cleaned.map((d) => d.creator_id)).size,
      verifiedFollowerRecords: cleaned.filter((d) => d.followers_verified_for_post).length
    },
    posts: cleaned
  };
}

export function computeCreatorSummary(posts) {
  const byCreator = new Map();
  for (const p of posts) {
    if (!byCreator.has(p.creator_id)) byCreator.set(p.creator_id, []);
    byCreator.get(p.creator_id).push(p);
  }

  const summary = [];
  for (const [creatorId, rows] of byCreator.entries()) {
    const last = rows[rows.length - 1];
    const postIds = new Set(rows.map((r) => r.post_id));
    const viewsArr = rows.map((r) => r.views);
    const likesArr = rows.map((r) => r.likes);
    const commentsArr = rows.map((r) => r.comments);
    const engArr = rows.map((r) => r.engagement_rate);
    const feeArr = rows.map((r) => r.estimated_fee).filter((f) => Number.isFinite(f) && f > 0);

    summary.push({
      creator_id: creatorId,
      platform: last.platform,
      category: last.category,
      total_posts: postIds.size,
      average_views: Math.round(mean(viewsArr)),
      median_views: Math.round(median(viewsArr)),
      maximum_views: Math.max(...viewsArr),
      average_likes: Math.round(mean(likesArr)),
      average_comments: Math.round(mean(commentsArr)),
      average_engagement_rate: Number(mean(engArr).toFixed(3)),
      verified_follower_records: rows.filter((r) => r.followers_verified_for_post).length,
      estimated_fee: feeArr.length ? Math.round(median(feeArr)) : null,
      followers: Math.round(median(rows.map((r) => r.followers).filter(Number.isFinite)))
    });
  }

  summary.sort((a, b) => b.average_views - a.average_views);
  return summary;
}

export function computeTrendScout(posts) {
  const tagWeekCounts = new Map();
  const allWeeks = new Set();
  const allTags = new Set();

  for (const p of posts) {
    const matches = p.caption.toLowerCase().match(/#[a-z0-9_]+/g) || [];
    const uniqueTags = new Set(matches.map((t) => t.slice(1)));
    for (const tag of uniqueTags) {
      allTags.add(tag);
      allWeeks.add(p.week_start);
      const key = `${tag}:::${p.week_start}`;
      tagWeekCounts.set(key, (tagWeekCounts.get(key) || 0) + 1);
    }
  }

  const byTag = new Map();
  for (const [key, count] of tagWeekCounts.entries()) {
    const [tag, weekStart] = key.split(":::");
    if (!byTag.has(tag)) byTag.set(tag, []);
    byTag.get(tag).push({ weekStart, count });
  }

  const trends = [];
  for (const [tag, points] of byTag.entries()) {
    points.sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    if (points.length < 3) continue;

    const n = points.length;
    const xMean = (n - 1) / 2;
    const yMean = mean(points.map((pt) => pt.count));
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - xMean) * (points[i].count - yMean);
      den += (i - xMean) * (i - xMean);
    }
    const slope = den === 0 ? 0 : num / den;
    const roundedSlope = Number(slope.toFixed(3));
    const status = roundedSlope > 0.02 ? "Rising" : roundedSlope < -0.02 ? "Declining" : "Stable";

    trends.push({
      hashtag: tag,
      total_posts: points.reduce((s, pt) => s + pt.count, 0),
      active_weeks: n,
      weekly_growth_slope: roundedSlope,
      trend_status: status
    });
  }

  trends.sort((a, b) => b.weekly_growth_slope - a.weekly_growth_slope || b.total_posts - a.total_posts);

  return {
    trends,
    uniqueTopics: allTags.size,
    weeksCovered: allWeeks.size
  };
}

// Phase 5: Lightweight Pure-JS Random Forest Regressor with TF-IDF + Categorical/Numeric features
function tokenizeCaption(text) {
  const words = (text.toLowerCase().match(/[a-z0-9_#]+/g) || []);
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]} ${words[i + 1]}`);
  }
  return tokens;
}

function buildDecisionTree(X, y, indices, maxDepth, minSamplesLeaf, rand, featureSubsetSize) {
  const nodeMean = mean(indices.map((i) => y[i]));
  if (maxDepth <= 0 || indices.length < minSamplesLeaf * 2) {
    return { leaf: true, value: nodeMean };
  }

  const numFeatures = X[0].length;
  const candidateFeatures = [];
  for (let f = 0; f < numFeatures; f++) candidateFeatures.push(f);
  // Shuffle and pick subset
  for (let i = candidateFeatures.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidateFeatures[i], candidateFeatures[j]] = [candidateFeatures[j], candidateFeatures[i]];
  }
  const features = candidateFeatures.slice(0, Math.min(featureSubsetSize, numFeatures));

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLoss = Infinity;
  let bestLeft = null;
  let bestRight = null;

  for (const f of features) {
    const vals = indices.map((i) => X[i][f]);
    const unique = [...new Set(vals)].sort((a, b) => a - b);
    if (unique.length < 2) continue;

    // Sample up to 8 thresholds
    const step = Math.max(1, Math.floor(unique.length / 8));
    for (let k = 0; k < unique.length - 1; k += step) {
      const thresh = (unique[k] + unique[k + 1]) / 2;
      const left = [];
      const right = [];
      for (const idx of indices) {
        if (X[idx][f] <= thresh) left.push(idx);
        else right.push(idx);
      }
      if (left.length < minSamplesLeaf || right.length < minSamplesLeaf) continue;

      const lMean = mean(left.map((i) => y[i]));
      const rMean = mean(right.map((i) => y[i]));
      let sse = 0;
      for (const i of left) sse += (y[i] - lMean) ** 2;
      for (const i of right) sse += (y[i] - rMean) ** 2;

      if (sse < bestLoss) {
        bestLoss = sse;
        bestFeature = f;
        bestThreshold = thresh;
        bestLeft = left;
        bestRight = right;
      }
    }
  }

  if (bestFeature === -1) {
    return { leaf: true, value: nodeMean };
  }

  return {
    leaf: false,
    feature: bestFeature,
    threshold: bestThreshold,
    left: buildDecisionTree(X, y, bestLeft, maxDepth - 1, minSamplesLeaf, rand, featureSubsetSize),
    right: buildDecisionTree(X, y, bestRight, maxDepth - 1, minSamplesLeaf, rand, featureSubsetSize)
  };
}

function predictTree(tree, row) {
  let node = tree;
  while (!node.leaf) {
    node = row[node.feature] <= node.threshold ? node.left : node.right;
  }
  return node.value;
}

export function trainInfluencerModel(posts) {
  const uniqueCreators = [...new Set(posts.map((p) => p.creator_id))];
  if (posts.length < 30 || uniqueCreators.length < 4) {
    return { trained: false, metrics: null, predict: null };
  }

  const rand = mulberry32(42);
  const shuffledCreators = [...uniqueCreators];
  for (let i = shuffledCreators.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffledCreators[i], shuffledCreators[j]] = [shuffledCreators[j], shuffledCreators[i]];
  }

  const testCount = Math.max(1, Math.round(shuffledCreators.length * 0.2));
  const testCreatorSet = new Set(shuffledCreators.slice(0, testCount));

  const platforms = [...new Set(posts.map((p) => p.platform))];
  const categories = [...new Set(posts.map((p) => p.category))];
  const followerMed = median(posts.map((p) => p.verified_followers).filter(Number.isFinite)) || 100000;

  // Build top 40 TF-IDF vocabulary
  const docFreq = new Map();
  for (const p of posts) {
    const uniq = new Set(tokenizeCaption(p.caption));
    for (const t of uniq) docFreq.set(t, (docFreq.get(t) || 0) + 1);
  }
  const vocab = [...docFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([term, df]) => ({ term, idf: Math.log((posts.length + 1) / (df + 1)) + 1 }));

  function featurize(row) {
    const f = Number.isFinite(row.verified_followers) ? row.verified_followers : followerMed;
    const vec = [Math.log1p(f), row.weekday, row.month];
    for (const pl of platforms) vec.push(row.platform === pl ? 1 : 0);
    for (const cat of categories) vec.push(row.category === cat ? 1 : 0);

    const toks = tokenizeCaption(row.caption);
    const counts = new Map();
    for (const t of toks) counts.set(t, (counts.get(t) || 0) + 1);
    for (const v of vocab) {
      const tf = (counts.get(v.term) || 0) / Math.max(1, toks.length);
      vec.push(tf * v.idf);
    }
    return vec;
  }

  const X = posts.map(featurize);
  const y = posts.map((p) => p.log_views);

  const trainIdx = [];
  const testIdx = [];
  posts.forEach((p, idx) => {
    if (testCreatorSet.has(p.creator_id)) testIdx.push(idx);
    else trainIdx.push(idx);
  });

  function fitForest(indices, nTrees = 35) {
    const trees = [];
    const mFeatures = Math.max(3, Math.floor(Math.sqrt(X[0].length)));
    for (let t = 0; t < nTrees; t++) {
      const boot = [];
      for (let i = 0; i < indices.length; i++) {
        boot.push(indices[Math.floor(rand() * indices.length)]);
      }
      trees.push(buildDecisionTree(X, y, boot, 6, 2, rand, mFeatures));
    }
    return trees;
  }

  const evalTrees = fitForest(trainIdx, 30);
  const actuals = [];
  const preds = [];
  for (const idx of testIdx) {
    const logPred = mean(evalTrees.map((t) => predictTree(t, X[idx])));
    actuals.push(Math.expm1(y[idx]));
    preds.push(Math.expm1(logPred));
  }

  const mae = mean(actuals.map((a, i) => Math.abs(a - preds[i])));
  const aMean = mean(actuals);
  const ssRes = actuals.reduce((s, a, i) => s + (a - preds[i]) ** 2, 0);
  const ssTot = actuals.reduce((s, a) => s + (a - aMean) ** 2, 0);
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

  // Refit on full dataset
  const allIdx = posts.map((_, i) => i);
  const fullTrees = fitForest(allIdx, 40);

  return {
    trained: true,
    metrics: {
      test_records: testIdx.length,
      test_creators: testCreatorSet.size,
      MAE_views: Math.round(mae),
      R2: Number(r2.toFixed(4))
    },
    predict(input) {
      const vec = featurize({
        verified_followers: input.followers,
        weekday: input.weekday,
        month: input.month || 11,
        platform: input.platform,
        category: input.category,
        caption: input.caption
      });
      const logPred = mean(fullTrees.map((t) => predictTree(t, vec)));
      return Math.max(0, Math.round(Math.expm1(logPred)));
    }
  };
}

// Phase 6: Isolation Forest Anomaly Detection
function buildIsolationTree(matrix, indices, depth, maxDepth, rand) {
  if (depth >= maxDepth || indices.length <= 1) {
    return { size: indices.length };
  }
  const dims = matrix[0].length;
  const f = Math.floor(rand() * dims);
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const idx of indices) {
    const v = matrix[idx][f];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  if (minVal === maxVal) {
    return { size: indices.length };
  }
  const split = minVal + rand() * (maxVal - minVal);
  const left = [];
  const right = [];
  for (const idx of indices) {
    if (matrix[idx][f] < split) left.push(idx);
    else right.push(idx);
  }
  return {
    feature: f,
    split,
    left: buildIsolationTree(matrix, left, depth + 1, maxDepth, rand),
    right: buildIsolationTree(matrix, right, depth + 1, maxDepth, rand)
  };
}

function pathLength(node, row, depth) {
  if (node.size !== undefined) {
    const n = node.size;
    if (n <= 1) return depth;
    const c = 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
    return depth + c;
  }
  return row[node.feature] < node.split
    ? pathLength(node.left, row, depth + 1)
    : pathLength(node.right, row, depth + 1);
}

export function detectAnomalies(posts, contamination = 0.05) {
  if (posts.length < 20) return [];

  const medViews = median(posts.map((p) => Math.log1p(p.views)));
  const medLikes = median(posts.map((p) => (Number.isFinite(p.likes) ? Math.log1p(p.likes) : NaN)));
  const medComments = median(posts.map((p) => (Number.isFinite(p.comments) ? Math.log1p(p.comments) : NaN)));
  const medEng = median(posts.map((p) => p.engagement_rate));

  const matrix = posts.map((p) => [
    Number.isFinite(p.views) ? Math.log1p(p.views) : medViews,
    Number.isFinite(p.likes) ? Math.log1p(p.likes) : medLikes,
    Number.isFinite(p.comments) ? Math.log1p(p.comments) : medComments,
    Number.isFinite(p.engagement_rate) ? p.engagement_rate : medEng
  ]);

  const rand = mulberry32(42);
  const subSize = Math.min(256, matrix.length);
  const maxDepth = Math.ceil(Math.log2(subSize));
  const cSub = 2 * (Math.log(subSize - 1) + 0.5772156649) - (2 * (subSize - 1)) / subSize;
  const trees = [];

  for (let t = 0; t < 80; t++) {
    const allIdx = matrix.map((_, i) => i);
    for (let i = allIdx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [allIdx[i], allIdx[j]] = [allIdx[j], allIdx[i]];
    }
    trees.push(buildIsolationTree(matrix, allIdx.slice(0, subSize), 0, maxDepth, rand));
  }

  const scored = posts.map((p, idx) => {
    const avgLen = mean(trees.map((t) => pathLength(t, matrix[idx], 0)));
    const score = Math.pow(2, -avgLen / cSub);
    const likeRatio = p.views > 0 && Number.isFinite(p.likes) ? p.likes / p.views : 0;

    let signal = "Multi-metric statistical outlier";
    if (p.views > 150000 && likeRatio < 0.01) {
      signal = "Low like-to-view ratio (<1%)";
    } else if (likeRatio > 0.2) {
      signal = "Unusually high like-to-view spike";
    } else if (Number.isFinite(p.engagement_rate) && p.engagement_rate > medEng * 2.2) {
      signal = "Elevated engagement rate";
    }

    return {
      ...p,
      anomaly_score: Number(score.toFixed(3)),
      signal,
      anomaly_status: "Flagged for review",
      review_state: "Flagged"
    };
  });

  scored.sort((a, b) => b.anomaly_score - a.anomaly_score);
  const flagCount = Math.max(1, Math.round(posts.length * contamination));
  return scored.slice(0, flagCount);
}

// Phase 7: Budget Optimizer
export function optimizeBudget(creatorSummary, budget, platformFilter = "all") {
  const candidates = creatorSummary
    .filter((c) => Number.isFinite(c.estimated_fee) && c.estimated_fee > 0)
    .filter((c) => platformFilter === "all" || c.platform === platformFilter)
    .map((c) => ({
      ...c,
      expected_views_proxy: c.median_views,
      views_per_budget_unit: c.median_views / c.estimated_fee
    }))
    .sort((a, b) => b.views_per_budget_unit - a.views_per_budget_unit);

  const selected = [];
  let remaining = budget;
  for (const c of candidates) {
    if (c.estimated_fee <= remaining) {
      selected.push({ ...c, allocation: c.estimated_fee });
      remaining -= c.estimated_fee;
    }
  }

  return {
    candidates,
    selected,
    plannedSpending: selected.reduce((s, c) => s + c.allocation, 0),
    remainingBudget: remaining
  };
}

// Phase 9: Multi-Agent Collaboration
export function runMultiAgentSystem({ trends, creatorSummary, modelMetrics, anomalies, budgetPlan }) {
  const rising = trends.filter((t) => t.trend_status === "Rising");
  const trendReport = {
    agent: "Trend Scout",
    finding: trends.length
      ? rising.length
        ? `Rising topics: ${rising.slice(0, 5).map((r) => `#${r.hashtag}`).join(", ")}`
        : "No clearly rising topics detected."
      : "Insufficient topic history."
  };

  const topCreators = creatorSummary.slice(0, 3).map((c) => c.creator_id);
  const intelReport = {
    agent: "Influencer Intel",
    finding: topCreators.length ? `Top historical-view creators: ${topCreators.join(", ")}` : "No creator data.",
    model_status: modelMetrics ? `Evaluated (MAE ${modelMetrics.MAE_views.toLocaleString()} views, R² ${modelMetrics.R2})` : "Skipped or unavailable"
  };

  const pendingFlags = anomalies.filter((a) => a.review_state !== "Cleared").length;
  const auditorReport = {
    agent: "Campaign Auditor",
    finding: `${pendingFlags} post(s) flagged for human review (${anomalies.length} total detected).`
  };

  const budgetReport = {
    agent: "Budget Optimizer",
    finding: budgetPlan.length
      ? `${budgetPlan.length} creators selected using historical views-per-fee.`
      : "No budget plan generated."
  };

  return {
    reports: [trendReport, intelReport, auditorReport, budgetReport],
    recommendation:
      "Validate creator history, inspect flagged engagement anomalies before contracting, align briefs with rising hashtags, and confirm verified creator fees prior to final budget lock."
  };
}

// Phase 10: CSV & Pure-JS ZIP Export
export function toCSV(rows, columns) {
  if (!rows.length) return "";
  const cols = columns || Object.keys(rows[0]);
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.join(",")];
  for (const r of rows) {
    lines.push(cols.map((c) => esc(r[c])).join(","));
  }
  return lines.join("\n");
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZipBlob(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: "application/zip" });
}

// Pure-JS Browser .xlsx Parser (for static Firebase Hosting without Python backend)
async function readZipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  const entries = new Map();

  // Locate EOCD
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Invalid .xlsx archive.");

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, decoder.decode(compData));
    } else if (method === 8) {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compData);
      writer.close();
      const outBuf = await new Response(ds.readable).arrayBuffer();
      entries.set(name, decoder.decode(outBuf));
    }
  }
  return entries;
}

function colRefToIdx(ref) {
  const letters = (ref || "").replace(/[^A-Za-z]/g, "").toUpperCase();
  let idx = 0;
  for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return Math.max(0, idx - 1);
}

export async function extractCSVFromXlsxBuffer(buffer) {
  const entries = await readZipEntries(buffer);
  const parser = new DOMParser();

  const sharedStrings = [];
  if (entries.has("xl/sharedStrings.xml")) {
    const ssDoc = parser.parseFromString(entries.get("xl/sharedStrings.xml"), "application/xml");
    for (const si of ssDoc.getElementsByTagNameNS("*", "si")) {
      const tNodes = si.getElementsByTagNameNS("*", "t");
      let txt = "";
      for (const t of tNodes) txt += t.textContent || "";
      sharedStrings.push(txt);
    }
  }

  const sheetKey = [...entries.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheetKey) throw new Error("No worksheet found inside .xlsx file.");

  const wsDoc = parser.parseFromString(entries.get(sheetKey), "application/xml");
  const rowsOut = [];
  let maxCols = 0;

  for (const rowEl of wsDoc.getElementsByTagNameNS("*", "row")) {
    const rowMap = new Map();
    for (const cell of rowEl.getElementsByTagNameNS("*", "c")) {
      const ref = cell.getAttribute("r") || "";
      const colIdx = ref ? colRefToIdx(ref) : rowMap.size;
      const ctype = cell.getAttribute("t") || "";
      const vNode = cell.getElementsByTagNameNS("*", "v")[0];
      let val = "";
      if (ctype === "s" && vNode) {
        val = sharedStrings[Number(vNode.textContent)] ?? "";
      } else if (ctype === "inlineStr") {
        for (const t of cell.getElementsByTagNameNS("*", "t")) val += t.textContent || "";
      } else if (vNode) {
        val = vNode.textContent || "";
      }
      rowMap.set(colIdx, val);
      if (colIdx + 1 > maxCols) maxCols = colIdx + 1;
    }
    if (rowMap.size) {
      const arr = [];
      for (let i = 0; i < maxCols; i++) arr.push(rowMap.get(i) ?? "");
      rowsOut.push(arr);
    }
  }

  if (!rowsOut.length) throw new Error("Excel worksheet is empty.");

  const headersNorm = rowsOut[0].map((h) => {
    const k = String(h).trim().toLowerCase().replace(/\s+/g, "_");
    return COLUMN_ALIASES[k] || k;
  });
  const dateCols = new Set(
    headersNorm.map((h, i) => (h === "published_at" || h === "followers_snapshot_date" ? i : -1)).filter((i) => i >= 0)
  );
  const excelEpoch = Date.UTC(1899, 11, 30);

  for (let r = 1; r < rowsOut.length; r++) {
    while (rowsOut[r].length < headersNorm.length) rowsOut[r].push("");
    for (const c of dateCols) {
      const raw = String(rowsOut[r][c] || "").trim();
      if (/^\d+(\.\d+)?$/.test(raw)) {
        const serial = Number(raw);
        if (serial >= 20000 && serial <= 80000) {
          rowsOut[r][c] = new Date(excelEpoch + serial * 86400000).toISOString().slice(0, 10);
        }
      }
    }
  }

  return rowsOut
    .map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(","))
    .join("\n");
}
