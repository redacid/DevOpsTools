# Tools

All tools run locally. Inputs you type are remembered between runs, except secrets (tokens,
keys, passwords).

## Network

### Subnet calculator

![Subnet calculator](images/subnet.png)

Network, broadcast, host range and masks for any IPv4 address and prefix, with a bit-level view
and the neighbouring subnets. The **Planner** splits a block into subnets sized by host count
(VLSM); **Overlaps** finds clashing CIDRs in a list.

### DNS lookup

![DNS lookup](images/dns.png)

All common record types at once, through the system resolver or a public one. TXT records are
split into SPF terms, DMARC tags and verification keys. **Compare resolvers** runs the same query
against several public resolvers and highlights answers that differ.

### TLS certificate

![TLS certificate](images/tls.png)

Connects to a server (any port, optional SNI) and shows the chain with validity, SANs, key type
and fingerprints, or decodes a pasted PEM.

### HTTP client

![HTTP client](images/http.png)

Any method, headers and body, with a timing breakdown (DNS, connect, TLS, waiting, download),
response headers, and the request as a curl command.

### Ping and traceroute

![Ping](images/ping.png)

Live latency chart with loss and jitter; traceroute lists every hop.

Also: **WHOIS** (domains and IPs, with registration timeline) and **Port check** (several TCP
ports at once).

## Security

### JWT encoder and decoder

![JWT](images/jwt.png)

Decodes a token, explains every claim (RFC 7519, OpenID Connect and common provider claims),
shows the validity timeline and checks the signature with a secret, PEM or JWK. **Encode**
builds a token from a claims table with date pickers, signs it with HMAC, RSA, RSA-PSS, ECDSA or
EdDSA, and can generate the secret or key pair.

Also: **Hash and checksum** (MD5, SHA family, HMAC, file checksums), **Generators** (passwords,
UUID v4/v7, secrets, SSH keys) and **Kubernetes Secret** decoder and builder.

## Data and text

### Format converter

![Format converter](images/converter.png)

JSON, JSONL, YAML, XML, TOML, INI, .env, CSV and TSV in any direction, with sorted keys and
indent options.

### Text diff

![Text diff](images/diff-light.png)

Side by side or unified, optionally ignoring whitespace; **JSON / YAML data** compares the
structure instead of the text.

### Regex tester

![Regex tester](images/regex.png)

JavaScript regular expressions with highlighted matches and groups. **Generate from text**
suggests a pattern from selected sample text, and common formats (dates, IPs, e-mails) are
detected in the input.

### Unix timestamp

![Unix timestamp](images/timestamp.png)

Epoch in seconds, milliseconds, microseconds or nanoseconds, ISO 8601 or RFC 2822 in; every
common format and your own list of time zones out. A date-time picker and quick shifts (±1 h,
±1 day) build timestamps.

### Cron expression

![Cron](images/cron.png)

Explains a cron expression in plain English and shows the next runs and a week heatmap, in local
time or UTC.

Also: **Base64**, **URL encoder and parser**, **Number base converter**,
**Units and transfer time**.

## Other

### QR code

![QR code](images/qr.png)

Text, URL or Wi-Fi join codes, with error-correction level and an optional logo in the centre.
Copy the image to the clipboard or save it as PNG.

### Spiral antenna calculator

![Spiral antenna](images/antenna.png)

Turns, wire length and coil height for a helical antenna at a given frequency, drawn to scale,
with estimated efficiency, gain and range.

Also: **Colour picker** with a screen eyedropper and colour formats, and **System information**
(OS, hardware, network interfaces, routes, listening ports with their processes, DNS servers and
the ARP table).
