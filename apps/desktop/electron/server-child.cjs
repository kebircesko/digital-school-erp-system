// Nis API-në si proces fëmijë; mbyllet vetë nëse mbyllet programi.
process.on("disconnect", () => process.exit(0));
process.on("message", (message) => {
  if (message === "stop") process.exit(0);
});
require(process.argv[2]);
