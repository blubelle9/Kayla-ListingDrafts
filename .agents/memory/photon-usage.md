---
name: Public Photon usage
description: Operational and privacy constraints for the public Photon geocoder.
---

The public Photon service is suitable for modest address suggestions, but it is best-effort: its terms allow throttling for extensive usage and do not guarantee availability.

**Why:** Address searches send user-entered text to a third-party service, and the public instance may change or become unavailable.

**How to apply:** Keep searches debounced and limited, disclose that the query is sent to Photon, preserve manual entry when suggestions fail, and consider a managed or self-hosted geocoder before usage grows.
