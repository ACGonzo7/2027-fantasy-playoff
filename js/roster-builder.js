(() => {
  const requirements = [
    ["QB",5],["RB",5],["WR",6],["TE",3],["K",3],["DEF",4],["FLEX",4]
  ];

  const positionNames = {
    QB:"Quarterbacks",
    RB:"Running Backs",
    WR:"Wide Receivers",
    TE:"Tight Ends",
    K:"Kickers",
    DEF:"Defenses",
    FLEX:"Mega Super Flex"
  };

  const positionLimits = {
    QB:1,
    RB:2,
    WR:4,
    TE:2,
    K:1
  };

  const mascots = {
    ARI:"Cardinals",ATL:"Falcons",BAL:"Ravens",BUF:"Bills",
    CAR:"Panthers",CHI:"Bears",CIN:"Bengals",CLE:"Browns",
    DAL:"Cowboys",DEN:"Broncos",DET:"Lions",GB:"Packers",
    HOU:"Texans",IND:"Colts",JAX:"Jaguars",KC:"Chiefs",
    LV:"Raiders",LAC:"Chargers",LAR:"Rams",MIA:"Dolphins",
    MIN:"Vikings",NE:"Patriots",NO:"Saints",NYG:"Giants",
    NYJ:"Jets",PHI:"Eagles",PIT:"Steelers",SF:"49ers",
    SEA:"Seahawks",TB:"Buccaneers",TEN:"Titans",WAS:"Commanders"
  };

  let playoffTeams = [];
  let slots = [];
  let playerPool = [];
  let builderInitialized = false;
  let playerSearch = "";
  let depthChartErrors = [];
  let builderDataReady = false;

  /* SERVER-CONTROLLED ROSTER SUBMISSION DEADLINE */

  let submissionStatusReady = false;
  let submissionsLocked = false;
  let deadlineMs = null;
  let deadlineAnchor = null;
  let deadlineTimer = null;
  let statusPoll = null;
  let checkingStatus = false;
  let builderLoadingStarted = false;
  let submitting = false;

  function deadlineReached() {
    if (!deadlineAnchor) return false;

    return performance.now() - deadlineAnchor.checkedAt >=
      deadlineAnchor.remaining;
  }

  function formatDeadline(value) {
    return new Intl.DateTimeFormat("en-US",{
      timeZone:"America/New_York",
      weekday:"short",
      month:"short",
      day:"numeric",
      hour:"numeric",
      minute:"2-digit",
      timeZoneName:"short"
    }).format(new Date(value));
  }

  function setSubmissionCardChecking(message) {
    if (submissionStatusReady || submissionsLocked) return;

    const card = document.getElementById("openSubmit");

    if (!card) return;

    card.disabled = true;

    const status = card.querySelector(".submission-status");
    const action = card.querySelector(".card-action");

    if (status) status.textContent = message;
    if (action) action.textContent = "Please wait...";
  }

  function showOpenSubmissionCard() {
    const card = document.getElementById("openSubmit");

    if (!card || submissionsLocked) return;

    card.disabled = false;

    const status = card.querySelector(".submission-status");
    const action = card.querySelector(".card-action");

    if (status) {
      status.textContent = "🏈 Roster Submissions Are Open";
    }

    if (action) {
      action.textContent = "Submit a Roster →";
    }

    let deadlineLabel = document.getElementById("rosterDeadline");

    if (!deadlineLabel) {
      deadlineLabel = document.createElement("span");

      deadlineLabel.id = "rosterDeadline";
      deadlineLabel.className = "submission-details";

      deadlineLabel.style.color = "#ffd982";
      deadlineLabel.style.fontWeight = "900";

      card.appendChild(deadlineLabel);
    }

    deadlineLabel.textContent =
      "Deadline: " + formatDeadline(deadlineMs);
  }

  /* ROSTER SUBMISSIONS LOCKED ANNOUNCEMENT */

  function lockRosterSubmissions() {
    if (submissionsLocked) return;

    submissionsLocked = true;
    submissionStatusReady = true;

    clearTimeout(deadlineTimer);
    clearInterval(statusPoll);

    const card = document.getElementById("openSubmit");

    if (card) {
      card.disabled = true;

      card.setAttribute("aria-expanded","false");

      card.style.cursor = "default";
      card.style.animation = "none";
      card.style.transform = "none";
      card.style.borderColor = "#69b5d6";
      card.style.boxShadow = "0 7px 20px #00152c55";

      const status = card.querySelector(".submission-status");
      const heading = card.querySelector("h3");
      const description = card.querySelector("p");
      const action = card.querySelector(".card-action");
      const details = card.querySelector(".submission-details");
      const deadlineLabel = document.getElementById("rosterDeadline");

      if (status) {
        status.textContent = "🔒 ROSTER SUBMISSIONS ARE LOCKED!";
      }

      if (heading) {
        heading.textContent = "Enjoy the Playoffs!";
      }

      if (description) {
        description.textContent = "Good luck to all our managers.";
      }

      if (action) {
        action.style.display = "none";
      }

      if (details) {
        details.textContent = "🏈 EVERY POINT COUNTS.";
      }

      if (deadlineLabel) {
        deadlineLabel.style.display = "none";
      }
    }

    const section = document.getElementById("submit");

    const tab = document.querySelector(
      '.tab[data-tab="submit"]'
    );

    const submitButton = document.getElementById(
      "builderSubmitButton"
    );

    const wasOpen =
      section && section.classList.contains("active");

    if (tab) {
      tab.disabled = true;
      tab.classList.remove("active");
    }

    if (submitButton) {
      submitButton.disabled = true;
    }

    if (wasOpen) {
      const leaderboardTab = document.querySelector(
        '.tab[data-tab="leaderboard"]'
      );

      if (leaderboardTab) leaderboardTab.click();
    }

    if (section) {
      section.classList.remove("active");
      section.hidden = true;
    }

    if (wasOpen && card) {
      card.scrollIntoView({
        block:"start",
        behavior:"auto"
      });
    }
  }

  function scheduleRosterLock() {
    clearTimeout(deadlineTimer);

    if (submissionsLocked || !deadlineAnchor) return;

    const remaining =
      deadlineAnchor.remaining -
      (performance.now() - deadlineAnchor.checkedAt);

    if (remaining <= 0) {
      lockRosterSubmissions();
      return;
    }

    deadlineTimer = setTimeout(
      scheduleRosterLock,
      Math.min(remaining,2147483647)
    );
  }

  async function checkSubmissionStatus() {
    if (submissionsLocked || checkingStatus) return;

    if (deadlineReached()) {
      lockRosterSubmissions();
      return;
    }

    checkingStatus = true;

    try {
      const response = await fetch("/api/send-rosters",{
        method:"GET",
        cache:"no-store",

        headers:{
          "Accept":"application/json"
        }
      });

      if (!response.ok) {
        throw new Error("Submission status unavailable.");
      }

      const status = await response.json();

      const nextDeadline = Date.parse(status.deadline);
      const serverTime = Date.parse(status.serverTime);

      if (
        typeof status.locked !== "boolean" ||
        !Number.isFinite(nextDeadline) ||
        !Number.isFinite(serverTime)
      ) {
        throw new Error("Invalid submission status.");
      }

      deadlineMs = nextDeadline;

      deadlineAnchor = {
        checkedAt:performance.now(),
        remaining:nextDeadline - serverTime
      };

      submissionStatusReady = true;

      if (status.locked || deadlineReached()) {
        lockRosterSubmissions();
        return;
      }

      if (submissionsLocked) return;

      showOpenSubmissionCard();
      scheduleRosterLock();

      if (!builderLoadingStarted) {
        builderLoadingStarted = true;
        waitForDatabase();
      }

      if (builderInitialized) {
        updateProgress();
      }

    } catch(error) {
      console.warn(
        "Could not verify submission status:",
        error
      );

      if (!submissionStatusReady) {
        setSubmissionCardChecking(
          "Checking roster availability — retrying..."
        );
      }

      if (deadlineReached()) {
        lockRosterSubmissions();
      }

    } finally {
      checkingStatus = false;
    }
  }

  function initializeSubmissionDeadline() {
    setSubmissionCardChecking(
      "Checking roster availability..."
    );

    statusPoll = setInterval(
      checkSubmissionStatus,
      60000
    );

    window.addEventListener(
      "pageshow",
      checkSubmissionStatus
    );

    document.addEventListener("visibilitychange",() => {
      if (!document.hidden) {
        checkSubmissionStatus();
      }
    });

    checkSubmissionStatus();
  }

  /* POSITION RECOGNITION */

  function normalizePosition(value) {
    const p = String(value || "").toUpperCase().trim();

    if (p === "QB" || p.includes("QUARTERBACK")) return "QB";
    if (p === "RB" || p.includes("RUNNING BACK")) return "RB";
    if (p === "WR" || p.includes("WIDE RECEIVER")) return "WR";
    if (p === "TE" || p.includes("TIGHT END")) return "TE";
    if (p === "K" || p === "PK" || p.includes("KICKER")) return "K";
    if (p === "DEF" || p === "D/ST" || p.includes("DEFENSE")) return "DEF";

    return "";
  }

  function getAbbreviation(player) {
    return normalizeAbbreviation(player.abbreviation || "");
  }

  function getTeamName(abbreviation) {
    const team = teamDatabase.find(t =>
      normalizeAbbreviation(getField(t,[
        "abbreviation","abbr","team abbreviation"
      ])) === abbreviation
    );

    return team
      ? getField(team,["team","team name","name"])
      : abbreviation;
  }

  function getEspnTeamId(abbreviation) {
    if (typeof ESPN_TEAM_IDS === "undefined") return null;

    if (ESPN_TEAM_IDS instanceof Map) {
      return ESPN_TEAM_IDS.get(abbreviation) || null;
    }

    return ESPN_TEAM_IDS[abbreviation] || null;
  }

  function getSlotOrder(slotKey) {
    const match = String(slotKey || "").match(/(\d+)$/);
    return match ? Number(match[1]) : 1;
  }

  /* ESPN DEPTH-CHART PLAYER EXTRACTION */

  function extractDepthChartCandidates(data) {
    const groups = data.depthCharts || data.depthchart || [];
    const candidates = [];

    if (!Array.isArray(groups) || !groups.length) {
      throw new Error("ESPN returned no depth-chart groups.");
    }

    groups.forEach(group => {
      const positions = group.positions || {};

      Object.entries(positions).forEach(([slotKey,positionData]) => {
        const positionInfo = positionData.position || {};

        const position = normalizePosition(
          positionInfo.abbreviation ||
          positionInfo.name ||
          positionInfo.displayName ||
          slotKey
        );

        if (!Object.prototype.hasOwnProperty.call(positionLimits,position)) {
          return;
        }

        const athletes = positionData.athletes || [];

        athletes.forEach((entry,index) => {
          const athlete = entry.athlete || entry;

          const name =
            athlete.displayName ||
            athlete.fullName ||
            athlete.shortName ||
            entry.displayName ||
            entry.fullName;

          const id = athlete.id || entry.id;

          if (!name || !id) return;

          candidates.push({
            id:String(id),
            name:String(name).trim(),
            position,
            depthRank:Number(entry.rank || athlete.rank || index + 1),
            slotOrder:getSlotOrder(slotKey),
            slotKey,
            groupName:group.name || ""
          });
        });
      });
    });

    if (!candidates.length) {
      throw new Error(
        "ESPN returned depth charts, but no player names could be extracted."
      );
    }

    return candidates;
  }

  function selectDepthChartPlayers(candidates) {
    const selected = [];

    ["QB","RB","WR","TE","K"].forEach(position => {
      const limit = positionLimits[position];

      const matching = candidates
        .filter(player => player.position === position)
        .sort((a,b) => {
          if (position === "WR" && a.slotOrder !== b.slotOrder) {
            return a.slotOrder - b.slotOrder;
          }

          return a.depthRank - b.depthRank;
        });

      const seen = new Set();

      for (const player of matching) {
        if (seen.has(player.id)) continue;

        selected.push(player);
        seen.add(player.id);

        if (seen.size >= limit) break;
      }

      if (selected.filter(p => p.position === position).length < limit) {
        console.warn(
          "ESPN depth chart has fewer than " + limit +
          " eligible " + position + " players."
        );
      }
    });

    return selected;
  }

  async function loadTeamDepthChart(team) {
    const teamId = getEspnTeamId(team.abbreviation);

    if (!teamId) {
      throw new Error("Missing ESPN team ID for " + team.abbreviation);
    }

    const url = "/api/depthcharts?teamId=" + encodeURIComponent(teamId);

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        "ESPN depth chart request failed (" + response.status + ")."
      );
    }

    const data = await response.json();
    const candidates = extractDepthChartCandidates(data);
    const selected = selectDepthChartPlayers(candidates);

    if (!selected.length) {
      throw new Error("No eligible players could be selected.");
    }

    const players = selected
      .filter(player => player.position !== "K")
      .map(player => ({
        id:"player-" + player.id,
        espnId:player.id,
        name:player.name,
        position:player.position,
        abbreviation:team.abbreviation,
        team:getTeamName(team.abbreviation),
        depthRank:player.depthRank,
        depthSlot:player.slotKey,
        label:player.name + " — " + team.abbreviation +
          " (" + player.position + ")"
      }));

    const kickerName = mascots[team.abbreviation] + " Kicker";

    players.push({
      id:"kicker-" + team.abbreviation,
      name:kickerName,
      position:"K",
      abbreviation:team.abbreviation,
      team:getTeamName(team.abbreviation),
      label:kickerName + " — " + team.abbreviation + " (K)"
    });

    return players;
  }

  function addTeamDefenses(players,teams) {
    teams.forEach(team => {
      const abbreviation = team.abbreviation;
      const defenseName = mascots[abbreviation] + " Defense";

      players.push({
        id:"defense-" + abbreviation,
        name:defenseName,
        position:"DEF",
        abbreviation,
        team:getTeamName(abbreviation),
        label:defenseName + " — " + abbreviation + " (DEF)"
      });
    });
  }

  /* SCORING & RULES ABOVE SUBMIT A ROSTER */

  function placeScoringCardFirst() {
    const actionCards = document.querySelector(".action-cards");
    const scoringCard = document.getElementById("openScoring");
    const submitCard = document.getElementById("openSubmit");

    if (
      actionCards &&
      scoringCard &&
      submitCard &&
      scoringCard.parentElement === actionCards &&
      submitCard.parentElement === actionCards
    ) {
      actionCards.insertBefore(scoringCard,submitCard);
    }
  }

  /* ROSTER BUILDER */

  function addBuilderTab() {
    const nav = document.querySelector(".tabs");

    if (!nav || document.getElementById("submit")) return;

    const button = document.createElement("button");

    button.className = "tab";
    button.dataset.tab = "submit";
    button.textContent = "📝 Submit Roster";

    nav.appendChild(button);

    const section = document.createElement("section");

    section.className = "tab-content";
    section.id = "submit";

    section.innerHTML = `
      <div class="section-heading">
        <h2>Build Your Playoff Roster</h2>
      </div>

      <div class="builder-panel">
        <h3>Manager Information</h3>

        <p class="builder-intro">
          Enter your information before building your 2027 playoff roster.
          Your roster must contain 30 unique selections and at least one
          player from every playoff team.
        </p>

        <div class="builder-fields">
          <input id="builderManager" type="text" maxlength="70"
            placeholder="Your name" autocomplete="name">

          <input id="builderEmail" type="email" maxlength="120"
            placeholder="Your email address" autocomplete="email">
        </div>
      </div>

      <div class="builder-panel">
        <h3>Roster Progress</h3>

        <div class="builder-progress">
          <span>Selections: <strong id="builderCount">0 / 30</strong></span>
          <span>Teams covered: <strong id="builderCoverage">0 / 14</strong></span>
        </div>

        <div class="builder-progress-bar">
          <div class="builder-progress-fill" id="builderFill"></div>
        </div>

        <div class="builder-team-grid" id="builderTeams"></div>
      </div>

      <div class="builder-panel">
        <h3>Player Selection</h3>

        <p class="builder-intro">
          Eligible players are selected from ESPN's team depth charts:
          starting QB, top 2 RBs, top 4 WRs, top 2 TEs and team kicker.
          Each team's defense is also available. Kickers are listed by team
          rather than individual player name. Mega Super Flex can be any
          position. A player can only be selected once.
        </p>

        <input class="builder-search" id="builderSearch" type="search"
          placeholder="Search players or teams...">

        <div id="builderSlots" class="builder-slots builder-position-grid"></div>
      </div>

      <div class="builder-panel">
        <h3>Roster Review</h3>

        <p class="builder-intro">
          Review your selections before submitting.
        </p>

        <div id="builderReview" class="builder-review builder-position-grid">
          <div class="builder-message builder-review-empty">
            Your roster selections will appear here.
          </div>
        </div>

        <div id="builderMessage" class="builder-message">
          Loading playoff team depth charts...
        </div>

        <div class="builder-actions">
          <button class="builder-button" id="builderReviewButton" type="button">
            Review My Roster
          </button>

          <button class="builder-button secondary" id="builderResetButton" type="button">
            Clear Roster
          </button>

          <button class="builder-button" id="builderSubmitButton" type="button" disabled>
            Submit Roster
          </button>
        </div>

        <p class="builder-intro">
          Your completed roster will be emailed securely to the league administrator
          when you submit it.
        </p>
      </div>
    `;

    document.querySelector("main").insertBefore(
      section,
      document.querySelector("footer")
    );

    button.addEventListener("click",() => {
      if (submissionsLocked || deadlineReached()) {
        lockRosterSubmissions();
        return;
      }

      if (!submissionStatusReady) return;

      document.querySelectorAll(".tab").forEach(b =>
        b.classList.remove("active")
      );

      document.querySelectorAll(".tab-content").forEach(s =>
        s.classList.remove("active")
      );

      button.classList.add("active");
      section.classList.add("active");

      initializeBuilder();
    });

    document.getElementById("builderSearch").addEventListener("input",e => {
      playerSearch = e.target.value.toLowerCase().trim();
      renderSlots();
    });

    document.getElementById("builderReviewButton")
      .addEventListener("click",reviewRoster);

    document.getElementById("builderResetButton")
      .addEventListener("click",resetRoster);

    document.getElementById("builderSubmitButton").addEventListener("click",async () => {
      const error = validateRoster();

      if (error) {
        showMessage(error,"error");
        return;
      }

      const submitButton = document.getElementById("builderSubmitButton");

      const managerName = document.getElementById("builderManager").value.trim();

      const managerEmail = document.getElementById("builderEmail").value.trim();

      const chosen = getChosenPlayers();

      submitting = true;

      submitButton.disabled = true;
      submitButton.textContent = "Sending...";

      showMessage("Submitting your roster. Please wait...","success");

      try {
        const response = await fetch("/api/send-rosters",{
          method:"POST",

          headers:{
            "Content-Type":"application/json"
          },

          body:JSON.stringify({
            managerName,
            managerEmail,

            players:chosen.map(({slot,player}) => ({
              slot:slot.position,
              number:slot.number,
              player
            }))
          })
        });

        const result = await response.json().catch(() => ({}));

        if (result.locked === true) {
          lockRosterSubmissions();

          throw new Error(
            "Roster submissions are locked! Enjoy the playoffs!"
          );
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.error ||
            result.details ||
            "Unable to submit your roster. Please try again."
          );
        }

        showMessage(
          "Your roster was submitted successfully and emailed to the league administrator.",
          "success"
        );

      } catch (submitError) {
        showMessage(
          submitError.message ||
          "An error occurred while submitting your roster. Please try again.",
          "error"
        );

      } finally {
        submitting = false;

        submitButton.textContent = "Submit Roster";
        updateProgress();
      }
    });
  }

  function initializeBuilder() {
    if (!builderDataReady) {
      showMessage(
        depthChartErrors.length
          ? "Some team depth charts could not be loaded: " +
            depthChartErrors.join("; ")
          : "ESPN depth charts are still loading. Please try again shortly.",
        "error"
      );

      return;
    }

    if (builderInitialized) {
      renderSlots();
      updateProgress();
      return;
    }

    builderInitialized = true;
    slots = [];

    requirements.forEach(([position,count]) => {
      for (let i=1;i<=count;i++) {
        slots.push({
          id:position + "-" + i,
          position,
          number:i,
          playerId:""
        });
      }
    });

    renderTeamCoverage();
    renderSlots();
    updateProgress();

    showMessage(
      "All playoff team depth charts loaded successfully.",
      "success"
    );
  }

  /* FULL UPPERCASE NFL TEAM NAMES */

  function renderTeamCoverage() {
    const container = document.getElementById("builderTeams");

    if (!container) return;

    container.innerHTML = "";

    playoffTeams.forEach(team => {
      const item = document.createElement("div");

      item.className = "builder-team";
      item.id = "coverage-" + team.abbreviation;

      const abbreviation = team.abbreviation;
      const city = getTeamCity(team.team,abbreviation);
      const mascot = mascots[abbreviation];

      item.textContent = (
        mascot ? city + " " + mascot : getTeamName(abbreviation)
      ).toUpperCase();

      container.appendChild(item);
    });
  }

  function getSelectedIds(exceptSlotId) {
    return new Set(
      slots
        .filter(slot => slot.id !== exceptSlotId && slot.playerId)
        .map(slot => slot.playerId)
    );
  }

  function getEligiblePlayers(slot) {
    const used = getSelectedIds(slot.id);

    return playerPool.filter(player => {
      if (used.has(player.id)) return false;

      if (slot.position !== "FLEX" &&
          player.position !== slot.position) {
        return false;
      }

      if (playerSearch) {
        const searchable = (
          player.name + " " +
          player.team + " " +
          player.abbreviation + " " +
          player.position
        ).toLowerCase();

        if (!searchable.includes(playerSearch)) return false;
      }

      return true;
    });
  }

  /* GROUPED POSITION LAYOUT */

  function createPositionGroup(position,count,reviewCount = null) {
    const group = document.createElement("div");

    group.className = "builder-position-group";
    group.dataset.position = position;

    if (position === "FLEX") {
      group.classList.add("builder-flex-group");
    }

    const header = document.createElement("div");

    header.className = "builder-position-header";

    const title = document.createElement("h4");

    title.className = "builder-position-title";

    title.textContent = positionNames[position] || position;

    const counter = document.createElement("span");

    counter.className = "builder-position-count";

    counter.textContent = reviewCount === null
      ? count + " slots"
      : reviewCount + " / " + count;

    header.appendChild(title);
    header.appendChild(counter);

    group.appendChild(header);

    const items = document.createElement("div");

    items.className = "builder-position-items";

    group.appendChild(items);

    return {group,items};
  }

  /* TIGHT ENDS AND KICKERS SHARE ONE COLUMN */

  function appendPositionGroup(container,group,position) {
    if (position === "TE") {
      const stack = document.createElement("div");

      stack.className = "builder-position-stack";

      stack.appendChild(group);
      container.appendChild(stack);

      return;
    }

    if (position === "K") {
      const stack = container.querySelector(".builder-position-stack");

      if (stack) {
        stack.appendChild(group);
        return;
      }
    }

    container.appendChild(group);
  }

  /* GROUPED PLAYER SELECTION */

  function renderSlots() {
    const container = document.getElementById("builderSlots");

    if (!container || !builderInitialized) return;

    container.innerHTML = "";

    requirements.forEach(([position,count]) => {
      const {group,items} = createPositionGroup(position,count);

      group.classList.add("builder-selection-group");

      slots.filter(s => s.position === position).forEach(slot => {
        const wrapper = document.createElement("div");

        wrapper.className = "roster-slot";

        const label = document.createElement("label");

        label.textContent =
          (position === "FLEX" ? "MEGA SUPER FLEX" : position) +
          " · SLOT " + slot.number;

        const select = document.createElement("select");

        select.id = "builder-slot-" + slot.id;
        label.htmlFor = select.id;

        const placeholder = document.createElement("option");

        placeholder.value = "";
        placeholder.textContent = "Choose a player...";

        select.appendChild(placeholder);

        const selected = playerPool.find(p => p.id === slot.playerId);

        if (selected) {
          const option = document.createElement("option");

          option.value = selected.id;
          option.textContent = selected.label;
          option.selected = true;

          select.appendChild(option);
        }

        getEligiblePlayers(slot).forEach(player => {
          if (player.id === slot.playerId) return;

          const option = document.createElement("option");

          option.value = player.id;
          option.textContent = player.label;

          select.appendChild(option);
        });

        select.value = slot.playerId || "";

        select.addEventListener("change",() => {
          slot.playerId = select.value;

          renderSlots();
          updateProgress();
          renderReview();
        });

        wrapper.appendChild(label);
        wrapper.appendChild(select);

        items.appendChild(wrapper);
      });

      appendPositionGroup(container,group,position);
    });
  }

  function getChosenPlayers() {
    return slots.map(slot => ({
      slot,
      player:playerPool.find(p => p.id === slot.playerId)
    })).filter(item => item.player);
  }

  function updateProgress() {
    const chosen = getChosenPlayers();

    const count = chosen.length;

    const covered = new Set(
      chosen.map(item => item.player.abbreviation)
    );

    document.getElementById("builderCount").textContent =
      count + " / 30";

    document.getElementById("builderCoverage").textContent =
      covered.size + " / 14";

    document.getElementById("builderFill").style.width =
      (count / 30 * 100) + "%";

    playoffTeams.forEach(team => {
      const badge = document.getElementById(
        "coverage-" + team.abbreviation
      );

      if (badge) {
        badge.classList.toggle(
          "filled",
          covered.has(team.abbreviation)
        );
      }
    });

    if (deadlineReached()) {
      lockRosterSubmissions();
    }

    const valid = submissionStatusReady &&
      !submissionsLocked &&
      !submitting &&
      builderDataReady &&
      count === 30 &&
      covered.size === 14 &&
      new Set(chosen.map(item => item.player.id)).size === 30;

    document.getElementById("builderSubmitButton").disabled = !valid;
  }

  /* GROUPED ROSTER REVIEW */

  function renderReview() {
    const container = document.getElementById("builderReview");

    if (!container) return;

    container.innerHTML = "";

    const chosen = getChosenPlayers();

    if (!chosen.length) {
      const empty = document.createElement("div");

      empty.className = "builder-message builder-review-empty";

      empty.textContent = "Your roster selections will appear here.";

      container.appendChild(empty);

      return;
    }

    requirements.forEach(([position,count]) => {
      const positionPlayers = chosen.filter(({slot}) =>
        slot.position === position
      );

      const {group,items} = createPositionGroup(
        position,
        count,
        positionPlayers.length
      );

      group.classList.add("builder-review-group");

      if (!positionPlayers.length) {
        const empty = document.createElement("div");

        empty.className = "builder-position-empty";

        empty.textContent = "No selections yet.";

        items.appendChild(empty);
      }

      positionPlayers.forEach(({slot,player}) => {
        const item = document.createElement("div");

        item.className = "builder-review-item";

        const heading = document.createElement("strong");

        heading.textContent =
          (slot.position === "FLEX" ? "FLEX" : slot.position) +
          " " + slot.number;

        const detail = document.createElement("span");

        detail.textContent =
          player.name + " — " + player.abbreviation;

        item.appendChild(heading);
        item.appendChild(detail);

        items.appendChild(item);
      });

      appendPositionGroup(container,group,position);
    });
  }

  /* ROSTER VALIDATION */

  function validateRoster() {
    if (submissionsLocked || deadlineReached()) {
      lockRosterSubmissions();

      return "Roster submissions are locked! Enjoy the playoffs!";
    }

    if (!submissionStatusReady) {
      return "Roster availability is still being verified.";
    }

    const manager = document.getElementById("builderManager").value.trim();

    const email = document.getElementById("builderEmail").value.trim();

    const chosen = getChosenPlayers();

    const covered = new Set(
      chosen.map(item => item.player.abbreviation)
    );

    if (!builderDataReady) {
      return "The playoff depth charts have not all loaded.";
    }

    if (!manager) {
      return "Please enter your name.";
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Please enter a valid email address.";
    }

    if (chosen.length !== 30) {
      return "Your roster needs 30 players. You currently have " +
        chosen.length + ".";
    }

    if (new Set(chosen.map(item => item.player.id)).size !== 30) {
      return "A player has been selected more than once.";
    }

    const missing = playoffTeams.filter(team =>
      !covered.has(team.abbreviation)
    );

    if (missing.length) {
      return "You still need a player from: " +
        missing.map(t => t.abbreviation).join(", ") + ".";
    }

    return "";
  }

  function reviewRoster() {
    renderReview();

    const error = validateRoster();

    if (error) {
      showMessage(error,"error");
      return;
    }

    showMessage(
      "Your roster passes all checks and is ready to submit.",
      "success"
    );
  }

  function showMessage(message,type) {
    const box = document.getElementById("builderMessage");

    if (!box) return;

    box.className = "builder-message" + (type ? " " + type : "");

    box.textContent = message;
  }

  function resetRoster() {
    if (!confirm("Clear all 30 roster selections?")) return;

    slots.forEach(slot => slot.playerId = "");

    playerSearch = "";

    document.getElementById("builderSearch").value = "";

    renderSlots();
    renderReview();
    updateProgress();

    showMessage("Your roster has been cleared.");
  }

  async function loadBuilderPlayoffTeams() {
    try {
      playoffTeams = await loadEspnStandings();

      if (!Array.isArray(playoffTeams) || playoffTeams.length !== 14) {
        throw new Error("ESPN did not return all 14 playoff teams.");
      }

      const results = await Promise.all(
        playoffTeams.map(async team => {
          try {
            const players = await loadTeamDepthChart(team);

            return {
              team,
              players,
              error:null
            };

          } catch(error) {
            return {
              team,
              players:[],
              error:team.abbreviation + ": " + error.message
            };
          }
        })
      );

      depthChartErrors = results
        .filter(result => result.error)
        .map(result => result.error);

      if (depthChartErrors.length) {
        builderDataReady = false;
        playerPool = [];

        showMessage(
          "Roster builder paused. These team depth charts could not be loaded: " +
          depthChartErrors.join(" | "),
          "error"
        );

        console.error(
          "Depth chart loading errors:",
          depthChartErrors
        );

        return;
      }

      playerPool = [];

      results.forEach(result => {
        playerPool.push(...result.players);
      });

      addTeamDefenses(playerPool,playoffTeams);

      builderDataReady = true;

      if (builderInitialized) {
        renderTeamCoverage();
        renderSlots();
        updateProgress();
      }

      showMessage(
        "All 14 playoff team depth charts loaded. " +
        playerPool.length +
        " eligible selections are available.",
        "success"
      );

      console.log(
        "Depth-chart roster builder loaded:",
        playoffTeams.length,
        "teams;",
        playerPool.length,
        "eligible players."
      );

    } catch(error) {
      builderDataReady = false;
      depthChartErrors = [error.message];

      showMessage(
        "The roster builder could not load playoff depth charts: " +
        error.message,
        "error"
      );

      console.error("Roster builder loading error:",error);
    }
  }

  function waitForDatabase() {
    if (submissionsLocked) return;

    if (
      typeof teamDatabase !== "undefined" &&
      teamDatabase.length &&
      typeof espnPlayerDatabase !== "undefined" &&
      espnPlayerDatabase.size
    ) {
      loadBuilderPlayoffTeams();
    } else {
      setTimeout(waitForDatabase,1000);
    }
  }

  /* INITIALIZE WEBSITE AND ROSTER BUILDER */

  placeScoringCardFirst();
  addBuilderTab();
  initializeSubmissionDeadline();
})();
