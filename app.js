/**
 * app.js - frontend for Pac-Man Maze Solver (improved ghost behavior)
 *
 * Replace this entire file. Ensure backend at API_BASE is running.
 */

const API_BASE = "http://127.0.0.1:8080/api"; // change if backend uses different host/port

// State
let currentGrid = null;      // 2D char array
let currentPath = [];        // solution path from backend [[r,c],...]
let ghosts = [];             // {x,y,id,elem,dir}
let pacmanPos = null;        // [r,c]
let animTimer = null;
let ghostTimer = null;
let score = 0;
let playing = false;

// DOM
const mazeContainer = document.getElementById("mazeContainer");
const mazeSelect = document.getElementById("mazeSelect");
const scoreValue = document.getElementById("scoreValue");
const speedRange = document.getElementById("speedRange");
const btnLoad = document.getElementById("btnLoad");
const btnSolve = document.getElementById("btnSolve");
const btnPlay = document.getElementById("btnPlay");
const btnReset = document.getElementById("btnReset");
const exportBtn = document.getElementById("exportBtn");
const saveBtn = document.getElementById("saveBtn");

btnLoad.addEventListener("click", loadMaze);
btnSolve.addEventListener("click", solveMaze);
btnPlay.addEventListener("click", () => {
  if (!playing) animatePath(currentPath);
});
btnReset.addEventListener("click", resetView);
exportBtn.addEventListener("click", exportGrid);
saveBtn.addEventListener("click", saveMazeDownload);

window.addEventListener("load", loadMazeList);

// --------------- API ------------------
async function loadMazeList(){
  try {
    const res = await fetch(`${API_BASE}/mazes`);
    const data = await res.json();
    mazeSelect.innerHTML = "";
    (data.mazes || []).forEach(n => {
      const opt = document.createElement("option");
      opt.value = n; opt.textContent = n;
      mazeSelect.appendChild(opt);
    });
    if (mazeSelect.options.length) mazeSelect.selectedIndex = 0;
  } catch (e) {
    console.error("loadMazeList:", e);
    alert("Could not load maze list. Is the backend running?");
  }
}

async function loadMaze(){
  stopAll();
  const name = mazeSelect.value;
  if (!name) return alert("Select a maze.");
  try {
    const res = await fetch(`${API_BASE}/maze/${encodeURIComponent(name)}`);
    if (!res.ok) throw new Error("maze not found");
    const data = await res.json();
    currentGrid = data.grid;
    currentPath = [];
    ghosts = [];
    pacmanPos = null;
    score = 0;
    updateScore();
    drawGrid(currentGrid);
  } catch (e) {
    console.error("loadMaze:", e);
    alert("Failed to load maze: "+e.message);
  }
}

async function solveMaze(){
  stopAll();
  const name = mazeSelect.value;
  if (!name) return alert("Select a maze.");
  try {
    const res = await fetch(`${API_BASE}/solve/${encodeURIComponent(name)}`);
    if (!res.ok) {
      const j = await res.json().catch(()=>({error:""}));
      throw new Error(j.error || "Cannot solve");
    }
    const data = await res.json();
    if (data.visited) markVisited(data.visited);
    currentPath = data.path || [];
    markSolution(currentPath);
  } catch (e) {
    console.error("solveMaze:", e);
    alert("Failed to solve: "+e.message);
  }
}

// --------------- Draw ------------------
function drawGrid(grid){
  mazeContainer.innerHTML = "";
  if (!grid) return;

  let pacFound = false;
  ghosts = [];

  for (let r=0; r<grid.length; r++){
    const rowDiv = document.createElement("div");
    rowDiv.className = "row";
    for (let c=0; c<grid[r].length; c++){
      const ch = grid[r][c];
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;

      if (ch === "#") cell.classList.add("wall");
      else cell.classList.add("path");

      // Pac-Man (first only)
      if (ch === "P" && !pacFound) {
        pacFound = true;
        pacmanPos = [r,c];
        addPacman(cell);
      }

      // Food
      if (ch === "F") {
        addFood(cell);
      }

      // Ghosts (G)
      if (ch === "G") {
        const id = ghosts.length;
        const g = {x:r,y:c,id,elem:null,dir:randomDir()};
        ghosts.push(g);
        addGhost(cell, g);
      }

      rowDiv.appendChild(cell);
    }
    mazeContainer.appendChild(rowDiv);
  }

  // If layout contained no ghosts, create one safe ghost automatically (bottom-right corner if path)
  if (ghosts.length === 0) {
    // find a spot for ghost: scan for last path cell not a wall and not pacman / food
    for (let r = grid.length-1; r>=0 && ghosts.length===0; r--) {
      for (let c = grid[r].length-1; c>=0 && ghosts.length===0; c--) {
        const ch = grid[r][c];
        if (ch !== "#" && !(pacmanPos && pacmanPos[0]===r && pacmanPos[1]===c)) {
          const cell = mazeContainer.children[r].children[c];
          const id = ghosts.length;
          const g = {x:r,y:c,id,elem:null,dir:randomDir()};
          ghosts.push(g);
          addGhost(cell,g);
        }
      }
    }
  }
}

// ---------- DOM helpers ----------
function addPacman(cell){
  cell.classList.add("pacman");
  const s = document.createElement("span");
  s.className = "emoji pacman";
  s.textContent = "😋";
  cell.appendChild(s);
}

function addFood(cell){
  cell.classList.add("food");
  const s = document.createElement("span");
  s.className = "emoji food";
  s.textContent = "🍓";
  cell.appendChild(s);
}

function addGhost(cell, ghost){
  cell.classList.add("ghost");
  const s = document.createElement("span");
  s.className = "emoji ghost";
  s.textContent = "👻";
  cell.appendChild(s);
  ghost.elem = s;
}

// ---------- marking visited / solution ----------
function markVisited(list){
  (list||[]).forEach(([x,y])=>{
    const row = mazeContainer.children[x];
    if (!row) return;
    const cell = row.children[y];
    if (!cell) return;
    if (cell.classList.contains("pacman")||cell.classList.contains("food")||cell.classList.contains("ghost")) return;
    cell.classList.add("visited");
  });
}

function markSolution(path){
  // clear old solution classes
  for (let r=0;r<mazeContainer.children.length;r++){
    for (let c=0;c<mazeContainer.children[r].children.length;c++){
      mazeContainer.children[r].children[c].classList.remove("solution");
    }
  }
  (path||[]).forEach(([x,y])=>{
    const row = mazeContainer.children[x];
    if (!row) return;
    const cell = row.children[y];
    if (!cell) return;
    if (cell.classList.contains("pacman")||cell.classList.contains("food")||cell.classList.contains("ghost")) return;
    cell.classList.add("solution");
  });
}

// ---------- animation ----------

function animatePath(path){
  if (!path || path.length===0) return alert("No path — press Solve first.");
  stopAll();
  playing = true;

  // Ensure pacmanPos exists
  if (!pacmanPos) {
    pacmanPos = path[0].slice();
    // place pacman visually
    const c = mazeContainer.children[pacmanPos[0]].children[pacmanPos[1]];
    if (c) addPacman(c);
  }

  let i = 0;
  const tick = Math.max(40, Number(speedRange.value) || 120);

  // ghost timer runs in parallel
  ghostTimer = setInterval(() => {
    moveGhosts();
  }, Math.max(90, tick - 20));

  animTimer = setInterval(() => {
    if (i >= path.length) {
      clearInterval(animTimer);
      animTimer = null;
      playing = false;
      clearInterval(ghostTimer);
      ghostTimer = null;
      return;
    }
    const [x,y] = path[i];
    movePacmanTo(x,y);

    // collect food if any
    const cell = mazeContainer.children[x]?.children[y];
    if (cell && cell.classList.contains("food")) {
      // remove food emoji & class
      const f = cell.querySelector(".emoji.food");
      if (f) f.remove();
      cell.classList.remove("food");
      score += 25;
      updateScore();
    }

    // if collided with ghost (ghost might already be there) handle
    ghosts.forEach(g=>{
      if (g.x === x && g.y === y) {
        // Pacman caught
        handlePacmanCaught();
      }
    });

    i++;
  }, tick);
}

function movePacmanTo(nx, ny){
  if (!pacmanPos) pacmanPos = [nx,ny];

  // remove pacman from old
  const [pr,pc] = pacmanPos;
  const oldCell = mazeContainer.children[pr]?.children[pc];
  if (oldCell) {
    oldCell.classList.remove("pacman");
    const pac = oldCell.querySelector(".emoji.pacman");
    if (pac) pac.remove();
  }

  // place at new
  const newCell = mazeContainer.children[nx]?.children[ny];
  if (newCell) {
    newCell.classList.remove("solution");
    newCell.classList.add("pacman");
    const s = document.createElement("span");
    s.className = "emoji pacman";
    s.textContent = "😋";
    newCell.appendChild(s);
  }
  pacmanPos = [nx,ny];
}

// ---------- ghost movement logic ----------
function moveGhosts(){
  if (!ghosts.length || !currentGrid) return;

  for (let gi=0; gi<ghosts.length; gi++){
    const g = ghosts[gi];

    // remove ghost emoji from old cell
    const oldCell = mazeContainer.children[g.x]?.children[g.y];
    if (oldCell) {
      const span = oldCell.querySelector(".emoji.ghost");
      if (span) span.remove();
      oldCell.classList.remove("ghost");
    }

    // compute chase probability dynamically:
    // - base low probability (0.25).
    // - if pacman close (manhattan <=6) increase to 0.7.
    // - if pacman is near the end of path (few steps left), reduce chase probability to allow success sometimes.
    let chaseProb = 0.25;
    if (pacmanPos) {
      const dist = Math.abs(pacmanPos[0]-g.x) + Math.abs(pacmanPos[1]-g.y);
      if (dist <= 6) chaseProb = 0.7;
      // if pacman has short remaining path, be more lenient:
      if (currentPath && currentPath.length > 0) {
        // find remaining steps: find index of pacmanPos in path (approx)
        let rem = Infinity;
        for (let i=0;i<currentPath.length;i++){
          if (currentPath[i][0] === pacmanPos[0] && currentPath[i][1] === pacmanPos[1]) { rem = currentPath.length - i - 1; break; }
        }
        if (rem <= 4) chaseProb = Math.max(0.12, chaseProb - 0.45); // allow chance to finish
      }
    }

    // choose move: either chase toward pacman (if chosen), else random walk
    let chosenDir = g.dir;
    if (Math.random() < chaseProb && pacmanPos) {
      // try greedy move toward pacman
      const dx = pacmanPos[0] - g.x;
      const dy = pacmanPos[1] - g.y;
      const cand = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx > 0) cand.push([1,0]); else if (dx < 0) cand.push([-1,0]);
        if (dy > 0) cand.push([0,1]); else if (dy < 0) cand.push([0,-1]);
      } else {
        if (dy > 0) cand.push([0,1]); else if (dy < 0) cand.push([0,-1]);
        if (dx > 0) cand.push([1,0]); else if (dx < 0) cand.push([-1,0]);
      }
      // add fallback directions
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(d=>{
        if (!cand.find(x=>x[0]===d[0] && x[1]===d[1])) cand.push(d);
      });

      // pick first valid candidate
      let moved=false;
      for (let d of cand){
        const nx = g.x + d[0], ny = g.y + d[1];
        if (canMove(nx,ny)) { chosenDir = d; moved=true; break; }
      }
      if (!moved) chosenDir = randomDir();
    } else {
      // random walk occasionally change direction
      if (Math.random() < 0.45) chosenDir = randomDir();
    }

    // attempt the move; if blocked, try others
    let nx = g.x + chosenDir[0], ny = g.y + chosenDir[1];
    if (!canMove(nx,ny)) {
      const tries = [[1,0],[-1,0],[0,1],[0,-1]];
      shuffle(tries);
      let ok=false;
      for (let d of tries){
        if (canMove(g.x + d[0], g.y + d[1])) { chosenDir = d; nx = g.x + d[0]; ny = g.y + d[1]; ok=true; break; }
      }
      if (!ok) { nx = g.x; ny = g.y; } // stay
    }

    g.x = nx; g.y = ny; g.dir = chosenDir;

    // place ghost in new cell
    const newCell = mazeContainer.children[g.x]?.children[g.y];
    if (newCell) {
      newCell.classList.add("ghost");
      const s = document.createElement("span");
      s.className = "emoji ghost";
      s.textContent = "👻";
      newCell.appendChild(s);
      g.elem = s;
    }

    // collision check
    if (pacmanPos && g.x === pacmanPos[0] && g.y === pacmanPos[1]) {
      handlePacmanCaught();
    }
  } // end for ghosts
}

// ---------- collision handler ----------
function handlePacmanCaught(){
  // Score penalty and stop animation
  score = Math.max(0, score - 20);
  updateScore();
  if (animTimer) {
    clearInterval(animTimer);
    animTimer = null;
  }
  if (ghostTimer) {
    clearInterval(ghostTimer);
    ghostTimer = null;
  }
  playing = false;
  alert("A ghost caught Pac-Man! Press Reset or animate again.");
}

// ---------- helpers ----------
function canMove(r,c){
  if (!currentGrid) return false;
  if (r < 0 || c < 0 || r >= currentGrid.length) return false;
  if (c >= currentGrid[r].length) return false;
  return currentGrid[r][c] !== "#";
}

function randomDir(){
  const ds = [[1,0],[-1,0],[0,1],[0,-1]];
  return ds[Math.floor(Math.random()*4)];
}
function shuffle(a){
  for (let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]]= [a[j],a[i]];
  }
}

// ---------- misc ----------
function updateScore(){ scoreValue.textContent = score; }

function stopAll(){
  if (animTimer) { clearInterval(animTimer); animTimer = null; }
  if (ghostTimer) { clearInterval(ghostTimer); ghostTimer = null; }
  playing = false;
}

function resetView(){
  stopAll();
  if (currentGrid) {
    ghosts = [];
    pacmanPos = null;
    currentPath = [];
    drawGrid(currentGrid);
    score = 0;
    updateScore();
  }
}

// export/save helpers
function exportGrid(){
  if (!currentGrid) return alert("Load a maze first.");
  const rows = currentGrid.map(r => r.join(""));
  document.getElementById("layoutText").value = rows.join("\n");
}
function saveMazeDownload(){
  const name = (document.getElementById("mazeName").value || "my_maze").trim();
  const layout = document.getElementById("layoutText").value.trim();
  if (!layout) return alert("Paste layout into textarea first.");
  const blob = new Blob([layout], {type:"text/plain"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name + ".txt"; document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}