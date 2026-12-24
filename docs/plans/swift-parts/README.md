# What the next iPhone and Mac parts must do

The web kit has 47 parts and Swift has 7. These pages say how each missing part must behave in Swift, read from its web version. They hold no look, no layout and no new values: that is for whoever designs and builds the part.

Each part has a page here and test cases in `swift/Tests/OrreryUITests/Planned/`.

## Order

What others need comes first, then the frame of an iPhone screen, chat, voice and the rest. This only loosely follows the build order in #118.

| Step | Parts |
|---|---|
| **1. Under everything** | [motion](motion.md), [haptics](haptics.md) |
| **2. A whole iPhone screen** | [list](list.md), [section](section.md), [navigation](navigation.md), [page header](page-header.md), [tab bar](tab-bar.md), [toolbar](toolbar.md) |
| **3. Chat** | [text area](text-area.md), [composer](composer.md), [code block](code-block.md), [message](message.md), [thread](thread.md) |
| **4. Voice** | [dialog](dialog.md) first (voice asks with it before a risky action), then [voice](voice.md) |
| **5. Everyday parts** | [popover](popover.md), [tooltip](tooltip.md), [checkbox](checkbox.md), [radio](radio.md), [chip](chip.md), [tabs](tabs.md), [callout](callout.md), [card](card.md), [moving list](moving-list.md) |
| **6. Data** | [table](table.md), [chart](chart.md) |
| **7. Feedback** | [toast](toast.md), [empty state](empty-state.md), [avatar](avatar.md) |

## Using the tests

1. Build the part so it has the names under "Expects" at the top of its test file, or rename them there.
2. Delete the `#if ORRERY_PLANNED_…` line and its `#endif`.
3. Move the file up beside `SmokeTests.swift` and run `swift test`.

Until then the cases do not run, so a green build says nothing about these parts. The compiler only checks that they are well-formed.

## What to know first

- **Line numbers** in the pages and tests point into the web kit and can drift as it changes.
- **Not tried on a device:** what a system control does by itself is marked where it was not checked.
- **"Proposed"** means the web has no such rule.
- **"No token yet"** lists web values that Swift has no name for. Several brands look alike in Swift until those exist.
- **Shared names:** a few test files expect the same helper, such as the copy state in message and code block, or the Return rule in composer and text area. Define it once.
- **Announcements:** a polite one uses low priority. Default and high both cut off what VoiceOver is saying.
