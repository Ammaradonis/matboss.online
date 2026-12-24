"""MatBoss call-proof hero: real cold-call moments (Ammar's question -> a school's answer) for matboss.online.

R2 call-recordings -> Deepgram per channel -> Ollama picks -> speech cleanup (aggressive, 1.4x, <= 7 s) -> review queue
(/matboss) -> publish (public R2 bucket + Storage Box) -> the site's live player. See hero-pipeline/README.md in the
matboss.online repository, where this package's source lives.
"""
