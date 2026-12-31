
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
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

    const playerList = players.map((item, index) => {
      const player = item.player || item;

      return `${index + 1}. ${player.name || "Unknown"} - ${player.position || ""} - ${player.team || player.abbreviation || ""}`;
    }).join("\n");

    const emailBody = `
New 2027 Fantasy NFL Playoff Roster Submission

Manager: ${managerName}
Manager Email: ${managerEmail}

PLAYER SELECTIONS
${playerList}

Total Players: ${players.length}
`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "2027 Fantasy Playoffs <rosters@send.fantasyplayoffleague.com>",
        to: ["Gonzales.aaronc@gmail.com"],
        subject: `New Fantasy Playoff Roster - ${managerName}`,
        text: emailBody
      })
    });

    const result = await response.json();

    if (!response.ok) {
      console.error("Resend error:", result);

      return res.status(500).json({
        error: "Unable to send roster email.",
        details: result.message || "Resend rejected the request."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Roster submitted successfully."
    });

  } catch (error) {
    console.error("Roster email error:", error);

    return res.status(500).json({
      error: "An unexpected email error occurred."
    });
  }
};
