#!/usr/bin/env python3
"""Build + Apple-sign the TickNote iOS Shortcut for /api/sessions/quick.

Apple rejects shortcuts://import-shortcut unless the url= is an iCloud share
link. Self-hosted files must be AEA1-signed so iPhone can open the .shortcut
download in the Shortcuts app. Signing uses RoutineHub HubSign.
"""

from __future__ import annotations

import json
import plistlib
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ORC = "\ufffc"
API_URL = "https://timeline.wangyang.wiki/api/sessions/quick"
FILE_URL = (
    "https://timeline.wangyang.wiki/shortcuts/TickNote-Add-Session.shortcut"
)
HUBSIGN_URL = "https://hubsign.routinehub.services/sign"
OUT_DIR = Path(__file__).resolve().parent.parent / "server" / "public" / "shortcuts"
OUT_UNSIGNED = OUT_DIR / "TickNote-Add-Session-unsigned.shortcut"
OUT_SIGNED = OUT_DIR / "TickNote-Add-Session.shortcut"


def dict_field(items: list) -> dict:
    return {
        "Value": {"WFDictionaryFieldValueItems": items},
        "WFSerializationType": "WFDictionaryFieldValue",
    }


def text_token(string: str, attachments: dict | None = None):
    if not attachments:
        return string
    return {
        "Value": {"string": string, "attachmentsByRange": attachments},
        "WFSerializationType": "WFTextTokenString",
    }


def build() -> dict:
    u_token = str(uuid.uuid4()).upper()
    u_note = str(uuid.uuid4()).upper()
    u_minutes = str(uuid.uuid4()).upper()
    u_auth = str(uuid.uuid4()).upper()
    u_result = str(uuid.uuid4()).upper()

    actions = [
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
            "WFWorkflowActionParameters": {
                "UUID": u_token,
                "WFTextActionText": "PASTE_MCP_TOKEN",
            },
        },
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.ask",
            "WFWorkflowActionParameters": {
                "UUID": u_note,
                "WFAskActionPrompt": "这段时间在做什么？（标题）",
                "WFInputType": "Text",
                "WFAskActionDefaultAnswer": "",
            },
        },
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.ask",
            "WFWorkflowActionParameters": {
                "UUID": u_minutes,
                "WFAskActionPrompt": "时长（分钟）。可留空：从上次结束接到现在。",
                "WFInputType": "Number",
            },
        },
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.gettext",
            "WFWorkflowActionParameters": {
                "UUID": u_auth,
                "WFTextActionText": text_token(
                    f"Bearer {ORC}",
                    {
                        "{7, 1}": {
                            "Type": "ActionOutput",
                            "OutputName": "Text",
                            "OutputUUID": u_token,
                        }
                    },
                ),
            },
        },
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
            "WFWorkflowActionParameters": {
                "UUID": u_result,
                "WFHTTPMethod": "POST",
                "ShowHeaders": True,
                "WFURL": API_URL,
                "WFHTTPHeaders": dict_field(
                    [
                        {
                            "WFItemType": 0,
                            "WFKey": {
                                "Value": {"string": "Authorization"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                            "WFValue": {
                                "Value": {
                                    "string": ORC,
                                    "attachmentsByRange": {
                                        "{0, 1}": {
                                            "Type": "ActionOutput",
                                            "OutputName": "Text",
                                            "OutputUUID": u_auth,
                                        }
                                    },
                                },
                                "WFSerializationType": "WFTextTokenString",
                            },
                        },
                        {
                            "WFItemType": 0,
                            "WFKey": {
                                "Value": {"string": "Content-Type"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                            "WFValue": {
                                "Value": {"string": "application/json"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                        },
                    ]
                ),
                "WFHTTPBodyType": "JSON",
                "WFJSONValues": dict_field(
                    [
                        {
                            "WFItemType": 0,
                            "WFKey": {
                                "Value": {"string": "note"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                            "WFValue": {
                                "Value": {
                                    "string": ORC,
                                    "attachmentsByRange": {
                                        "{0, 1}": {
                                            "Type": "ActionOutput",
                                            "OutputName": "Ask For Input",
                                            "OutputUUID": u_note,
                                        }
                                    },
                                },
                                "WFSerializationType": "WFTextTokenString",
                            },
                        },
                        {
                            "WFItemType": 3,
                            "WFKey": {
                                "Value": {"string": "minutes"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                            "WFValue": {
                                "Value": {
                                    "string": ORC,
                                    "attachmentsByRange": {
                                        "{0, 1}": {
                                            "Type": "ActionOutput",
                                            "OutputName": "Ask For Input",
                                            "OutputUUID": u_minutes,
                                        }
                                    },
                                },
                                "WFSerializationType": "WFTextTokenString",
                            },
                        },
                        {
                            "WFItemType": 0,
                            "WFKey": {
                                "Value": {"string": "device"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                            "WFValue": {
                                "Value": {"string": "Shortcuts"},
                                "WFSerializationType": "WFTextTokenString",
                            },
                        },
                    ]
                ),
            },
        },
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.notification",
            "WFWorkflowActionParameters": {
                "WFNotificationActionTitle": "TickNote",
                "WFNotificationActionBody": text_token(
                    f"已推送时间块 {ORC}",
                    {
                        "{7, 1}": {
                            "Type": "ActionOutput",
                            "OutputName": "Contents of URL",
                            "OutputUUID": u_result,
                        }
                    },
                ),
            },
        },
    ]

    input_classes = [
        "WFAppStoreAppContentItem",
        "WFArticleContentItem",
        "WFContactContentItem",
        "WFDateContentItem",
        "WFEmailAddressContentItem",
        "WFGenericFileContentItem",
        "WFImageContentItem",
        "WFiTunesProductContentItem",
        "WFLocationContentItem",
        "WFDCMapsLinkContentItem",
        "WFAVAssetContentItem",
        "WFPDFContentItem",
        "WFPhoneNumberContentItem",
        "WFRichTextContentItem",
        "WFSafariWebPageContentItem",
        "WFStringContentItem",
        "WFURLContentItem",
    ]

    # Match Apple unsigned export key set (HubSign / iOS import are picky).
    return {
        "WFWorkflowClientVersion": "1300.0.5",
        "WFWorkflowClientRelease": "3.0",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {
            "WFWorkflowIconStartColor": 463140079,
            "WFWorkflowIconGlyphNumber": 59846,
        },
        "WFWorkflowImportQuestions": [
            {
                "ActionIndex": 0,
                "Category": "Parameter",
                "ParameterKey": "WFTextActionText",
                "Text": "粘贴网站「设置 → MCP」生成的令牌（不要带 Bearer 前缀）",
                "DefaultValue": "",
            }
        ],
        "WFWorkflowInputContentItemClasses": input_classes,
        "WFWorkflowTypes": ["WatchKit", "NCWidget"],
        "WFWorkflowActions": actions,
    }


def sign_with_hubsign(workflow: dict) -> bytes:
    xml = plistlib.dumps(workflow, fmt=plistlib.FMT_XML).decode("utf-8")
    payload = json.dumps(
        {"shortcutName": "TickNote Add Session", "shortcut": xml}
    ).encode("utf-8")
    req = urllib.request.Request(
        HUBSIGN_URL,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "cherri/v2.3.0",
            "Origin": "https://routinehub.co",
            "Referer": "https://routinehub.co/",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        body = resp.read()
    if not body.startswith(b"AEA1"):
        raise RuntimeError(
            f"HubSign response is not an AEA1 shortcut (head={body[:16]!r})"
        )
    return body


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    workflow = build()
    unsigned = plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY)
    OUT_UNSIGNED.write_bytes(unsigned)
    signed = sign_with_hubsign(workflow)
    OUT_SIGNED.write_bytes(signed)
    print(f"wrote {OUT_UNSIGNED} ({OUT_UNSIGNED.stat().st_size} bytes, unsigned)")
    print(f"wrote {OUT_SIGNED} ({OUT_SIGNED.stat().st_size} bytes, AEA1 signed)")
    print(f"install URL (open on iPhone): {FILE_URL}")
    print(
        "note: shortcuts://import-shortcut only accepts iCloud share URLs; "
        "use the HTTPS .shortcut file above."
    )


if __name__ == "__main__":
    try:
        main()
    except urllib.error.URLError as err:
        raise SystemExit(f"HubSign failed: {err}") from err
