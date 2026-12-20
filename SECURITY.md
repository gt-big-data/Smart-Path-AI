# Security Policy

## Supported versions

Only the latest commit on `main` (the deployed version) receives security fixes.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report privately using GitHub's
[private vulnerability reporting](https://github.com/gt-big-data/Smart-Path-AI/security/advisories/new)
(Security tab → "Report a vulnerability"). Include:

- A description of the issue and its impact
- Steps to reproduce, or a proof of concept
- The affected endpoint, page, or file

We aim to acknowledge reports within 5 business days and to ship a fix or
mitigation for confirmed issues as quickly as is practical. Please give us a
reasonable chance to fix the problem before disclosing it publicly.

## Scope

In scope: this repository (React frontend and Node/Express API) and its
deployment configuration. Issues in the separate AI server repository should be
reported there.

Out of scope: denial of service through sheer traffic volume, social
engineering, and findings that require a compromised user device.

## Handling secrets

Never commit `.env` files, API keys, session cookies, or service-account files.
If a secret is committed by accident, rotate it immediately; deleting it from a
later commit does not remove it from git history.
