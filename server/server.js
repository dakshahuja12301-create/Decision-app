import express from "express";
import { randomUUID } from "crypto";

const app = express();
app.use(express.json());
app.use(express.static("../public"));

const decisions = {};

const WEIGHTS = { love: 2, fine: 1, meh: 0, no: -3 };

// CREATE DECISION
app.post("/create", (req, res) => {
  const { title, options, duration } = req.body;
  const id = randomUUID();

  decisions[id] = {
    title,
    options: options.map(t => ({ text: t, votes: [] })),
    voters: new Set(),
    closed: false,
    createdAt: Date.now(),
    duration: duration || null
  };

  res.json({ id });
});

// GET DECISION
app.get("/decision/:id", (req, res) => {
  const d = decisions[req.params.id];
  if (!d) return res.sendStatus(404);

  res.json({
    title: d.title,
    options: d.options.map(o => o.text),
    closed: d.closed,
    votes: d.options.reduce((a, b) => a + b.votes.length, 0),
    endsAt: d.duration ? d.createdAt + d.duration : null
  });
});

// CLOSE VOTING
app.post("/close/:id", (req, res) => {
  const d = decisions[req.params.id];
  if (!d) return res.sendStatus(404);
  d.closed = true;
  res.sendStatus(200);
});

// VOTE
app.post("/vote/:id", (req, res) => {
  const d = decisions[req.params.id];
  if (!d || d.closed) return res.status(403).json({ error: "Voting closed" });

  const { optionIndex, vote, voterId } = req.body;
  if (!voterId || d.voters.has(voterId)) {
    return res.status(403).json({ error: "Already voted" });
  }

  if (!WEIGHTS[vote] && WEIGHTS[vote] !== 0) return res.sendStatus(400);

  d.options[optionIndex].votes.push(WEIGHTS[vote]);
  d.voters.add(voterId);
  res.sendStatus(200);
});

// RESULT
app.get("/result/:id", (req, res) => {
  const d = decisions[req.params.id];
  if (!d) return res.sendStatus(404);

  const scored = d.options
    .map(o => {
      if (!o.votes.length) return null;
      const sum = o.votes.reduce((a, b) => a + b, 0);
      const veto = o.votes.filter(v => v === -3).length / o.votes.length >= 0.3;
      return { text: o.text, score: sum - (veto ? 3 : 0), votes: o.votes.length };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) {
    return res.json({ winner: null, tie: false, confidence: "none", topTwo: [] });
  }

  const [top, second] = scored;
  const tie = second && top.score === second.score && top.votes >= 2;

  let confidence = "weak";
  if (top.score >= top.votes) confidence = "strong";
  else if (top.score >= top.votes / 2) confidence = "medium";

  res.json({
    winner: tie ? null : top.text,
    tie,
    confidence,
    topTwo: scored.slice(0, 2)
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
