import { useState, useEffect, useCallback } from "react";

// ─── 將此處替換為你的 GAS Web App URL ───────────────────────
const GAS_URL = "https://script.google.com/macros/s/AKfycby8PYG9QeveJakimdpLZpxCQlq67MExmTxL9KaxxXgi9SCAawiMfhXo35HQb3m7Bfte/exec";

// 當前玩家（登入後應從 auth 取得，此處先 hardcode 示範）
const CURRENT_USER = { id: "P001", name: "黃小強" };

// ── 段位表 ────────────────────────────────────────────────────
const RANKS = [
  { name: "Bronze I",  min: 0,    max: 999,  color: "#CD7F32", emoji: "🥉" },
  { name: "Silver I",  min: 1000, max: 1499, color: "#C0C0C0", emoji: "🥈" },
  { name: "Gold I",    min: 1500, max: 1999, color: "#FFD700", emoji: "🥇" },
  { name: "Platinum",  min: 2000, max: 2499, color: "#00BFFF", emoji: "🔵" },
  { name: "Diamond",   min: 2500, max: 9999, color: "#B9F2FF", emoji: "💎" },
];

function getRank(pts) {
  return RANKS.find(r => pts >= r.min && pts <= r.max) || RANKS[0];
}
function getProgress(pts) {
  const r = getRank(pts);
  if (r.max === 9999) return 100;
  return Math.round(((pts - r.min) / (r.max - r.min + 1)) * 100);
}
function getNextRank(pts) {
  const idx = RANKS.indexOf(getRank(pts));
  return RANKS[idx + 1] || null;
}

// ── 通用 GAS fetch（解決 CORS：使用 no-cors → text） ─────────
async function gasGet() {
  const res  = await fetch(GAS_URL, { method: "GET" });
  return res.json();
}
async function gasPost(body) {
  // GAS Web App 需要用 JSONP trick 或 application/x-www-form-urlencoded
  // 最簡單作法：POST with text/plain body（GAS 可正常解析）
  const res = await fetch(GAS_URL, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return res.json();
}

// ── UI 元件 ──────────────────────────────────────────────────
const GlowCard = ({ children, className = "", style = {} }) => (
  <div style={{
    borderRadius: 18,
    padding: "16px",
    background: "linear-gradient(135deg,#1a1a1a 0%,#0f0f0f 100%)",
    border: "1px solid rgba(57,255,20,0.15)",
    boxShadow: "0 0 20px rgba(57,255,20,0.05),inset 0 1px 0 rgba(57,255,20,0.08)",
    ...style,
  }}>
    {children}
  </div>
);

const NeonText = ({ children }) => (
  <span style={{ textShadow: "0 0 10px #39FF14,0 0 25px #39FF14" }}>{children}</span>
);

const Spinner = () => (
  <div style={{
    width: 20, height: 20, borderRadius: "50%",
    border: "2px solid rgba(57,255,20,0.2)",
    borderTopColor: "#39FF14",
    animation: "spin 0.8s linear infinite",
    display: "inline-block",
  }} />
);

// ── 主 App ────────────────────────────────────────────────────
export default function EraBilliards() {
  const [tab,         setTab]         = useState("dashboard");
  const [loading,     setLoading]     = useState(true);
  const [refreshing,  setRefreshing]  = useState(false);
  const [apiError,    setApiError]    = useState("");
  const [toastMsg,    setToastMsg]    = useState("");
  const [toastOk,     setToastOk]    = useState(true);

  // 資料
  const [leaderboard, setLeaderboard] = useState([]);
  const [players,     setPlayers]     = useState([]);
  const [myData,      setMyData]      = useState(null);

  // 表單
  const [opponent,    setOpponent]    = useState(null);  // { id, name }
  const [score,       setScore]       = useState("");
  const [result,      setResult]      = useState("win");
  const [submitting,  setSubmitting]  = useState(false);
  const [submitted,   setSubmitted]   = useState(false);

  // ── 讀取 GAS ─────────────────────────────────────────────
  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setApiError("");
    try {
      const data = await gasGet();
      if (data.error) throw new Error(data.error);

      setLeaderboard(data.leaderboard || []);
      setPlayers((data.players || []).filter(p => p.id !== CURRENT_USER.id));

      // 找自己的資料
      const me = (data.leaderboard || []).find(p => p.id === CURRENT_USER.id);
      if (me) setMyData(me);
    } catch (err) {
      setApiError("無法連線至伺服器，顯示本機快取資料。\n" + err.message);
      // fallback 本機假資料
      const fallback = [
        { rank:1, id:"P001", name:"陳建宏", wins:142, losses:18, points:2800, winRate:88.8 },
        { rank:2, id:"P002", name:"林志偉",  wins:128, losses:24, points:2560, winRate:84.2 },
        { rank:3, id:"P003", name:"王大明",  wins:115, losses:31, points:2300, winRate:78.8 },
        { rank:4, id:"P004", name:"張俊傑",   wins:98, losses:28, points:1960, winRate:77.8 },
        { rank:5, id:"P005", name:"劉宗翰",   wins:87, losses:30, points:1740, winRate:74.4 },
        { rank:6, id:"P006", name:"黃偉成",   wins:73, losses:35, points:1460, winRate:67.6 },
        { rank:7, id:"P007", name:"吳志豪",   wins:61, losses:40, points:1220, winRate:60.4 },
        { rank:8, id:"P008", name:"蔡明哲",   wins:50, losses:45, points:1000, winRate:52.6 },
      ];
      setLeaderboard(fallback);
      setPlayers(fallback.filter(p => p.id !== CURRENT_USER.id).map(p => ({ id: p.id, name: p.name })));
      setMyData(fallback.find(p => p.id === CURRENT_USER.id));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ── Toast ────────────────────────────────────────────────
  function showToast(msg, ok = true) {
    setToastMsg(msg); setToastOk(ok);
    setTimeout(() => setToastMsg(""), 3000);
  }

  // ── 送出比賽紀錄 ─────────────────────────────────────────
  async function handleSubmit() {
    if (!opponent || !score) return;
    setSubmitting(true);
    try {
      const res = await gasPost({
        reporterId: CURRENT_USER.id,
        opponentId: opponent.id,
        score,
        result,
        date: new Date().toISOString().slice(0, 10),
      });
      if (res.error) throw new Error(res.error);

      setSubmitted(true);
      showToast(`${result === "win" ? "🏆 勝！" : "💀 敗"} ${res.ptsChange > 0 ? "+" : ""}${res.ptsChange} 積分已同步`, result === "win");
      await fetchData(true); // 重新讀取最新排名
      setTimeout(() => {
        setSubmitted(false); setOpponent(null); setScore(""); setResult("win");
      }, 2200);
    } catch (err) {
      showToast("⚠️ 送出失敗：" + err.message, false);
    } finally {
      setSubmitting(false);
    }
  }

  // ─── 衍生資料 ────────────────────────────────────────────
  const pts      = myData?.points || 0;
  const myRank   = getRank(pts);
  const progress = getProgress(pts);
  const nextRank = getNextRank(pts);

  const top5 = leaderboard.slice(0, 5);

  // ============================================================
  //  RENDER
  // ============================================================
  return (
    <div style={{
      background: "#0a0a0a", minHeight: "100vh",
      fontFamily: "'Noto Sans TC','PingFang TC',sans-serif",
      color: "#e8e8e8", maxWidth: 430, margin: "0 auto",
      position: "relative", overflow: "hidden",
    }}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        * { box-sizing: border-box; }
        input:focus { outline: none; }
        button { -webkit-tap-highlight-color: transparent; }
      `}</style>

      {/* Grid BG */}
      <div style={{
        position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0,
        backgroundImage: "linear-gradient(rgba(57,255,20,0.03) 1px,transparent 1px),linear-gradient(90deg,rgba(57,255,20,0.03) 1px,transparent 1px)",
        backgroundSize: "32px 32px",
      }} />

      {/* ── Header ── */}
      <div style={{
        position: "sticky", top: 0, zIndex: 50,
        background: "rgba(10,10,10,0.92)", backdropFilter: "blur(16px)",
        borderBottom: "1px solid rgba(57,255,20,0.1)",
        padding: "14px 18px 12px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: "50%",
            background: "radial-gradient(circle at 35% 35%,#50ff25,#1a8000)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 18, boxShadow: "0 0 12px rgba(57,255,20,0.5)",
          }}>🎱</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: 2, color: "#fff" }}>
              時代<NeonText>撞球</NeonText>
            </div>
            <div style={{ fontSize: 10, color: "rgba(57,255,20,0.5)", letterSpacing: 3 }}>ERA BILLIARDS</div>
          </div>
        </div>

        {/* 同步按鈕 */}
        <button onClick={() => fetchData(true)} disabled={refreshing}
          style={{
            padding: "6px 14px", borderRadius: 20,
            border: "1px solid rgba(57,255,20,0.3)",
            background: "rgba(57,255,20,0.06)", color: "#39FF14",
            fontSize: 12, cursor: "pointer", display: "flex",
            alignItems: "center", gap: 6, fontFamily: "inherit",
          }}>
          {refreshing ? <Spinner /> : "↻"}
          {refreshing ? "同步中" : "重整"}
        </button>
      </div>

      {/* ── Toast ── */}
      <div style={{
        position: "fixed", top: 78, left: "50%", zIndex: 100,
        transform: `translateX(-50%) translateY(${toastMsg ? 0 : -16}px)`,
        opacity: toastMsg ? 1 : 0,
        transition: "all 0.3s cubic-bezier(0.34,1.56,0.64,1)",
        background: toastOk ? "rgba(57,255,20,0.15)" : "rgba(255,80,80,0.15)",
        border: `1px solid ${toastOk ? "rgba(57,255,20,0.4)" : "rgba(255,80,80,0.4)"}`,
        backdropFilter: "blur(12px)", borderRadius: 30,
        padding: "10px 20px", fontSize: 13, fontWeight: 600,
        color: toastOk ? "#39FF14" : "#ff6060", whiteSpace: "nowrap",
      }}>{toastMsg}</div>

      {/* ── API 錯誤橫幅 ── */}
      {apiError && (
        <div style={{
          margin: "12px 16px 0", padding: "10px 14px", borderRadius: 12,
          background: "rgba(255,160,0,0.08)", border: "1px solid rgba(255,160,0,0.3)",
          fontSize: 12, color: "#FFA040", lineHeight: 1.6, position: "relative", zIndex: 1,
        }}>
          ⚠️ {apiError.split("\n")[0]}
        </div>
      )}

      {/* ── Content ── */}
      <div style={{ padding: "16px 16px 100px", position: "relative", zIndex: 1 }}>

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, paddingTop: 80 }}>
            <Spinner />
            <div style={{ fontSize: 13, color: "rgba(57,255,20,0.5)", letterSpacing: 2 }}>連線至試算表…</div>
          </div>
        ) : (

        <>
          {/* ════════════ DASHBOARD ════════════ */}
          {tab === "dashboard" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "fadeUp 0.3s ease" }}>

              {/* Rank Card */}
              <GlowCard style={{
                background: "linear-gradient(135deg,#141a0d,#0a0f07)",
                border: "1px solid rgba(57,255,20,0.25)",
                boxShadow: "0 0 40px rgba(57,255,20,0.07)",
                padding: "24px 20px",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: 3, marginBottom: 6 }}>
                      {CURRENT_USER.name} 的段位
                    </div>
                    <div style={{ fontSize: 28, fontWeight: 900, color: myRank.color, textShadow: `0 0 16px ${myRank.color}80`, lineHeight: 1 }}>
                      {myRank.name}
                    </div>
                    <div style={{ fontSize: 44, fontWeight: 900, color: "#39FF14", textShadow: "0 0 20px rgba(57,255,20,0.6)", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
                      {pts.toLocaleString()}
                    </div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>積分 · 排名第 {myData?.rank ?? "?"} 名</div>
                  </div>
                  <div style={{
                    width: 72, height: 72, borderRadius: "50%",
                    border: `2px solid ${myRank.color}`,
                    boxShadow: `0 0 18px ${myRank.color}40`,
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34,
                  }}>{myRank.emoji}</div>
                </div>

                {/* Progress */}
                <div style={{ marginTop: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7, fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
                    <span>{myRank.name}</span>
                    {nextRank && <span>{nextRank.name}（差 {nextRank.min - pts} 分）</span>}
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                    <div style={{
                      height: "100%", width: `${progress}%`, borderRadius: 4,
                      background: "linear-gradient(90deg,#1a8000,#39FF14)",
                      boxShadow: "0 0 10px rgba(57,255,20,0.6)",
                      transition: "width 0.9s cubic-bezier(0.34,1.56,0.64,1)",
                    }} />
                  </div>
                  <div style={{ textAlign: "right", marginTop: 5, fontSize: 11, color: "rgba(57,255,20,0.6)" }}>{progress}%</div>
                </div>
              </GlowCard>

              {/* Quick Stats */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                {[
                  { label: "勝場", value: myData?.wins ?? "—", icon: "🏆" },
                  { label: "敗場", value: myData?.losses ?? "—", icon: "💀" },
                  { label: "勝率", value: myData ? myData.winRate + "%" : "—", icon: "📊" },
                ].map(s => (
                  <GlowCard key={s.label} style={{ padding: "14px 10px", textAlign: "center" }}>
                    <div style={{ fontSize: 22, marginBottom: 4 }}>{s.icon}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "#39FF14" }}>{s.value}</div>
                    <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", marginTop: 2, letterSpacing: 1 }}>{s.label}</div>
                  </GlowCard>
                ))}
              </div>

              {/* Live Leaderboard Preview */}
              <GlowCard>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: 3 }}>即時排行</span>
                  <button onClick={() => setTab("leaderboard")}
                    style={{ fontSize: 11, color: "#39FF14", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                    查看全部 →
                  </button>
                </div>
                {top5.slice(0, 3).map((p, i) => (
                  <div key={p.id} style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "9px 0",
                    borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.05)" : "none",
                  }}>
                    <span style={{ fontSize: 13, color: "rgba(255,255,255,0.25)", width: 16, textAlign: "center" }}>{p.rank}</span>
                    <div style={{
                      width: 32, height: 32, borderRadius: "50%",
                      background: "rgba(57,255,20,0.08)", border: "1px solid rgba(57,255,20,0.2)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 700, color: "#39FF14",
                    }}>{p.name[0]}</div>
                    <span style={{ flex: 1, fontSize: 14, color: p.id === CURRENT_USER.id ? "#39FF14" : "#ddd" }}>
                      {p.name} {p.id === CURRENT_USER.id ? "（你）" : ""}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#fff", fontVariantNumeric: "tabular-nums" }}>
                      {p.points.toLocaleString()}
                    </span>
                  </div>
                ))}
              </GlowCard>
            </div>
          )}

          {/* ════════════ LEADERBOARD ════════════ */}
          {tab === "leaderboard" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, animation: "fadeUp 0.3s ease" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: 4, padding: "4px 0" }}>
                即時排行榜（共 {leaderboard.length} 位）
              </div>

              {leaderboard.map((p, i) => {
                const isMe = p.id === CURRENT_USER.id;
                const pRank = getRank(p.points);
                const rankColors = ["#FFD700","#C0C0C0","#CD7F32"];
                const numColor = rankColors[i] || "rgba(255,255,255,0.3)";

                return (
                  <GlowCard key={p.id} style={{
                    padding: "14px 16px",
                    border: isMe ? "1px solid rgba(57,255,20,0.4)" : "1px solid rgba(57,255,20,0.1)",
                    background: isMe ? "linear-gradient(135deg,#0d1f0d,#081208)" : undefined,
                    boxShadow: isMe ? "0 0 20px rgba(57,255,20,0.08)" : undefined,
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: "50%",
                        border: `1px solid ${numColor}50`,
                        background: `${numColor}12`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 700, color: numColor, flexShrink: 0,
                      }}>{p.rank}</div>

                      <div style={{
                        width: 44, height: 44, borderRadius: "50%",
                        background: `${pRank.color}18`,
                        border: `1px solid ${pRank.color}40`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 20, flexShrink: 0,
                      }}>{pRank.emoji}</div>

                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: isMe ? "#39FF14" : "#e0e0e0" }}>
                          {p.name} {isMe && <span style={{ fontSize: 11, opacity: 0.7 }}>（你）</span>}
                        </div>
                        <div style={{ marginTop: 6, height: 3, borderRadius: 2, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                          <div style={{
                            height: "100%", width: `${p.winRate}%`,
                            background: `linear-gradient(90deg,${pRank.color}60,${pRank.color})`, borderRadius: 2,
                          }} />
                        </div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginTop: 4 }}>
                          {p.wins}勝 {p.losses}敗
                        </div>
                      </div>

                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontSize: 20, fontWeight: 800, color: pRank.color }}>{p.winRate}%</div>
                        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>
                          {p.points.toLocaleString()} 分
                        </div>
                      </div>
                    </div>
                  </GlowCard>
                );
              })}
            </div>
          )}

          {/* ════════════ MATCH REPORT ════════════ */}
          {tab === "report" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "fadeUp 0.3s ease" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: 4, padding: "4px 0" }}>
                回報比賽結果
              </div>

              <GlowCard style={{ padding: "22px 18px" }}>

                {/* 對手選擇 */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 11, color: "rgba(57,255,20,0.7)", letterSpacing: 3, display: "block", marginBottom: 10 }}>
                    選擇對手
                  </label>
                  {players.length === 0 ? (
                    <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 13 }}>載入中…</div>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      {players.map(p => (
                        <button key={p.id} onClick={() => setOpponent(p)}
                          style={{
                            padding: "10px 8px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit",
                            border: `1px solid ${opponent?.id === p.id ? "rgba(57,255,20,0.6)" : "rgba(255,255,255,0.08)"}`,
                            background: opponent?.id === p.id ? "rgba(57,255,20,0.1)" : "rgba(255,255,255,0.02)",
                            color: opponent?.id === p.id ? "#39FF14" : "rgba(255,255,255,0.6)",
                            fontSize: 14, fontWeight: opponent?.id === p.id ? 700 : 400,
                            transition: "all 0.18s",
                          }}>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 結果 */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 11, color: "rgba(57,255,20,0.7)", letterSpacing: 3, display: "block", marginBottom: 10 }}>
                    比賽結果
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    {[["win","🏆 我贏了","#39FF14"],["loss","💀 我輸了","#ff6060"]].map(([val, label, col]) => (
                      <button key={val} onClick={() => setResult(val)}
                        style={{
                          padding: "14px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700,
                          border: `1px solid ${result === val ? col + "60" : "rgba(255,255,255,0.08)"}`,
                          background: result === val ? col + "12" : "rgba(255,255,255,0.02)",
                          color: result === val ? col : "rgba(255,255,255,0.4)",
                          transition: "all 0.18s",
                        }}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 比分 */}
                <div style={{ marginBottom: 24 }}>
                  <label style={{ fontSize: 11, color: "rgba(57,255,20,0.7)", letterSpacing: 3, display: "block", marginBottom: 10 }}>
                    最終比分（例：7-4）
                  </label>
                  <input type="text" placeholder="7 - 4" value={score} onChange={e => setScore(e.target.value)}
                    style={{
                      width: "100%", padding: "14px 16px", borderRadius: 12,
                      border: "1px solid rgba(57,255,20,0.2)", background: "rgba(255,255,255,0.03)",
                      color: "#39FF14", fontSize: 22, fontWeight: 700, textAlign: "center",
                      fontFamily: "monospace", letterSpacing: 4,
                    }}
                    onFocus={e => e.target.style.borderColor = "rgba(57,255,20,0.5)"}
                    onBlur={e => e.target.style.borderColor = "rgba(57,255,20,0.2)"}
                  />
                </div>

                {/* 送出 */}
                <button onClick={handleSubmit}
                  disabled={!opponent || !score || submitting || submitted}
                  style={{
                    width: "100%", padding: "16px", borderRadius: 14, border: "none",
                    background: submitted
                      ? "rgba(57,255,20,0.3)"
                      : !opponent || !score
                        ? "rgba(255,255,255,0.05)"
                        : "linear-gradient(135deg,#1a8000,#39FF14)",
                    color: !opponent || !score ? "rgba(255,255,255,0.25)" : "#0a0a0a",
                    fontSize: 16, fontWeight: 900, cursor: !opponent || !score ? "not-allowed" : "pointer",
                    letterSpacing: 3, fontFamily: "inherit",
                    boxShadow: opponent && score && !submitted ? "0 0 20px rgba(57,255,20,0.4)" : "none",
                    transition: "all 0.3s", display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
                  }}>
                  {submitting ? <><Spinner /> 同步中…</> : submitted ? "✓ 已送出！" : "送出並同步至 Sheets"}
                </button>
              </GlowCard>

              <GlowCard style={{ padding: "14px 16px" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", letterSpacing: 2, marginBottom: 6 }}>資料流向</div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", lineHeight: 1.8 }}>
                  送出後，積分將即時寫入 Google Sheets，雙方排名同步更新。勝場 <span style={{color:"#39FF14"}}>+{50}</span>，敗場 <span style={{color:"#ff6060"}}>-{20}</span>。
                </div>
              </GlowCard>
            </div>
          )}
        </>
        )}
      </div>

      {/* ── Bottom Nav ── */}
      <div style={{
        position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)",
        width: "100%", maxWidth: 430,
        background: "rgba(10,10,10,0.95)", backdropFilter: "blur(20px)",
        borderTop: "1px solid rgba(57,255,20,0.1)",
        display: "flex", zIndex: 50, padding: "8px 0 20px",
      }}>
        {[
          { id: "dashboard", label: "主頁",  icon: "🎯" },
          { id: "leaderboard", label: "排行", icon: "🏆" },
          { id: "report",   label: "回報",  icon: "🎱" },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
              gap: 4, padding: "8px 0", border: "none", background: "transparent",
              cursor: "pointer", color: tab === t.id ? "#39FF14" : "rgba(255,255,255,0.3)",
              transition: "all 0.2s", fontFamily: "inherit",
            }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: tab === t.id ? "rgba(57,255,20,0.1)" : "transparent",
              border: tab === t.id ? "1px solid rgba(57,255,20,0.2)" : "1px solid transparent",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 20, boxShadow: tab === t.id ? "0 0 10px rgba(57,255,20,0.15)" : "none",
              transition: "all 0.2s",
            }}>{t.icon}</div>
            <span style={{ fontSize: 11, fontWeight: tab === t.id ? 700 : 400, letterSpacing: 1 }}>{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
