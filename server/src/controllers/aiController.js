export function createAiController({ askMatch }) {
  return {
    /**
     * Mandatory contract:
     * POST /api/matches/:id/ask
     * Body: { question } -> { answer, grounded, refused, toolsUsed, matchCycle, asOfSeq }
     */
    async ask(req, res) {
      const { id } = req.validated.params;
      const { question } = req.validated.body;
      const result = await askMatch({ matchId: id, question });
      return res.status(200).json(result);
    },
  };
}
