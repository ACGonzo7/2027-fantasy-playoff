/* ROSTER SUBMISSION DEADLINE */

const DEFAULT_ROSTER_LOCK_AT = "2027-01-16T16:30:00-05:00";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");

    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  const configuredDeadline =
    process.env.ROSTER_LOCK_AT || DEFAULT_ROSTER_LOCK_AT;

  const lockTime = Date.parse(configuredDeadline);

  if (
    !/(Z|[+-]\d{2}:\d{2})$/.test(configuredDeadline) ||
    !Number.isFinite(lockTime)
  ) {
    console.error("Invalid roster submission deadline.");

    return res.status(503).json({
      success: false,
      error: "Roster submissions are temporarily unavailable."
    });
  }

  const serverTime = Date.now();
  const locked = serverTime >= lockTime;
  const deadline = new Date(lockTime).toISOString();

  /* WEBSITE SUBMISSION STATUS */

  if (req.method === "GET") {
    return res.status(200).json({
      locked,
      deadline,
      serverTime: new Date(serverTime).toISOString()
    });
  }

  /* AUTOMATIC ROSTER LOCK */

  if (locked) {
    return res.status(403).json({
      success: false,
      locked: true,
      deadline,
      error: "Roster submissions are locked! Enjoy the playoffs!"
    });
  }

  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Email service is not configured."
    });
  }

  try {
    const { managerName, managerEmail, players } = req.body || {};

    if (
      !managerName ||
      !managerEmail ||
      !Array.isArray(players) ||
      players.length !== 30
    ) {
      return res.status(400).json({
        error: "Manager details and all 30 player selections are required."
      });
    }

    // Names only for the league administrator.

    const adminPlayerList = players.map((item) => {
      const player = item.player || item;
      return player.name || "Unknown";
    }).join("\n");

    // Complete roster for the submitting participant.

    const fullPlayerList = players.map((item, index) => {
      const player = item.player || item;

      return `${index + 1}. ${player.name || "Unknown"} - ${player.position || ""} - ${player.team || player.abbreviation || ""}`;
    }).join("\n");

    // Email sent privately to the league administrator.

    const adminEmailBody = `
New 2027 Fantasy NFL Playoff Roster Submission

Manager: ${managerName}
Manager Email: ${managerEmail}

PLAYER NAMES
${adminPlayerList}

Total Players: ${players.length}
`;

    const adminResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",

      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        from: "2027 Fantasy Playoffs <rosters@send.fantasyplayoffleague.com>",
        to: ["Gonzales.aaronc@gmail.com"],
        subject: `New Fantasy Playoff Roster - ${managerName}`,
        text: adminEmailBody
      })
    });

    const adminResult = await adminResponse.json();

    if (!adminResponse.ok) {
      console.error("Admin email error:", adminResult);

      return res.status(500).json({
        error: "Unable to send roster email.",
        details: adminResult.message || "Resend rejected the request."
      });
    }

    // Full roster confirmation sent to the participant.

    const submitterEmailBody = `
Hi ${managerName},

Thank you for submitting your 2027 Fantasy NFL Playoff roster!

We have successfully received your roster.

YOUR SUBMITTED ROSTER
${fullPlayerList}

Total Players: ${players.length}

Good luck!

AG

2027 Fantasy Playoffs
`;

    const submitterResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",

      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        from: "2027 Fantasy Playoffs <rosters@send.fantasyplayoffleague.com>",
        to: [managerEmail],
        subject: "Your 2027 Fantasy NFL Playoff Roster Submission",
        text: submitterEmailBody
      })
    });

    const submitterResult = await submitterResponse.json();

    if (!submitterResponse.ok) {
      console.error("Submitter confirmation email error:", submitterResult);

      // The administrator already received the roster.

      return res.status(200).json({
        success: true,
        message: "Roster submitted successfully. Confirmation email could not be sent.",
        confirmationEmailSent: false
      });
    }

    return res.status(200).json({
      success: true,
      message: "Roster submitted successfully. Confirmation email sent.",
      confirmationEmailSent: true
    });

  } catch (error) {
    console.error("Roster email error:", error);

    return res.status(500).json({
      error: "An unexpected email error occurred."
    });
  }
};
