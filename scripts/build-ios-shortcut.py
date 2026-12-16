#!/usr/bin/env python3
"""Generate the unsigned TickNote iOS Shortcut (.shortcut) for /api/sessions/quick."""

from __future__ import annotations

import plistlib
import urllib.parse
import uuid
from pathlib import Path

ORC = "\ufffc"
API_URL = "https://timeline.wangyang.wiki/api/sessions/quick"
FILE_URL = (
    "https://timeline.wangyang.wiki/shortcuts/TickNote-Add-Session.shortcut"
)
OUT = (
    Path(__file__).resolve().parent.parent
    / "server"
    / "public"
    / "shortcuts"
    / "TickNote-Add-Session.shortcut"
)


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

    return {
        "WFWorkflowClientVersion": "1300.0.5",
        "WFWorkflowClientRelease": "3.0",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowHasShortcutInputVariables": False,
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
        "WFQuickActionSurfaces": [],
        "WFWorkflowActions": actions,
        "WFWorkflowOutputContentItemClasses": [],
    }


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("wb") as f:
        plistlib.dump(build(), f, fmt=plistlib.FMT_XML)
    import_url = (
        "shortcuts://import-shortcut?name="
        + urllib.parse.quote("TickNote Add Session")
        + "&url="
        + urllib.parse.quote(FILE_URL, safe="")
    )
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
    print(import_url)


if __name__ == "__main__":
    main()
