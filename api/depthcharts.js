module.exports = async (req, res) => {
  const teamId = String(req.query.teamId || "");

  // Only allow numeric ESPN team IDs
  if (!/^\d+$/.test(teamId)) {
    return res.status(400).json({
      error: "A valid ESPN team ID is required."
    });
  }

  const espnUrl =
    `https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${teamId}/depthcharts`;

  try {
    const response = await fetch(espnUrl);

    if (!response.ok) {
      return res.status(response.status).json({
        error: "ESPN returned an error.",
        status: response.status
      });
    }

    const data = await response.json();

    res.setHeader(
      "Cache-Control",
      "s-maxage=300, stale-while-revalidate=600"
    );

    return res.status(200).json(data);

  } catch (error) {
    console.error("ESPN depth chart error:", error);

    return res.status(500).json({
      error: "Unable to retrieve ESPN depth chart.",
      details: error.message
    });
  }
};
