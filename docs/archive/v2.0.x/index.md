---
layout: home
title: 'xJet'
titleTemplate: 'Fast TypeScript test runner'
hero:
  name: 'xJet'
  text: 'Run Automated Tests Anywhere, Effortlessly'
  tagline: A test runner for TypeScript and JavaScript with a Jest-like API, isolated worker threads, coverage on any engine, and module mocks.
  actions:
    - theme: brand
      text: Get Started
      link: /guide
    - theme: alt
      text: Release Notes
      link: /release
    - theme: alt
      text: View on GitHub
      link: https://github.com/remotex-labs/xJet
  image:
    src: /logo.png
    alt: 'xJet logo'
features:
  - icon: 🧪
    title: Familiar API
    details: describe, test, it, hooks, .each tables, and expect, with the modifiers you already know from Jest.
  - icon: 🧵
    title: Isolated and parallel
    details: Every spec file is bundled with esbuild and runs in its own worker thread, several at a time.
  - icon: 🔄
    title: Mocks that reach
    details: Mock a binding, a whole module by id, a property, a global, or an environment variable, and restore it all in one call.
  - icon: 📊
    title: Coverage on any engine
    details: Counters built into your TypeScript count lines, functions, and branches on workers and remote runners, with Jest's reports and thresholds.
  - icon: 🧭
    title: Readable output
    details: A live terminal view, code frames mapped to TypeScript, and json, JUnit, TeamCity, or custom reporters for CI and IDEs.
  - icon: ⏱️
    title: Fake timers
    details: Control setTimeout, setInterval, and Date.now, with async helpers like waitFor and flushPromises.
---
