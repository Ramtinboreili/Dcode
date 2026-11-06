from __future__ import annotations

import json

from conftest import make_config

from dcode.llm import AssistantTurn, LLMClient, parse_text_tool_calls, strip_thinking

KNOWN = ["read_file", "run_command"]


def test_strip_thinking():
    assert strip_thinking("<think>plan...</think>Answer") == "Answer"
    assert strip_thinking("<think>never closed") == ""
    assert strip_thinking("plain") == "plain"


def test_parse_hermes_tool_call_tags():
    text = 'Let me look.\n<tool_call>\n{"name": "read_file", "arguments": {"path": "a.py"}}\n</tool_call>'
    rest, calls = parse_text_tool_calls(text, KNOWN)
    assert rest == "Let me look."
    assert calls[0]["function"]["name"] == "read_file"
    assert json.loads(calls[0]["function"]["arguments"]) == {"path": "a.py"}


def test_parse_fenced_and_bare_json():
    _, calls = parse_text_tool_calls('```json\n{"name": "run_command", "parameters": {"command": "ls"}}\n```', KNOWN)
    assert calls[0]["function"]["name"] == "run_command"
    _, calls = parse_text_tool_calls('{"name": "read_file", "arguments": "{\\"path\\": \\"b\\"}"}', KNOWN)
    assert json.loads(calls[0]["function"]["arguments"]) == {"path": "b"}


def test_unknown_tools_and_prose_are_left_alone():
    text = 'Here is JSON: {"name": "delete_everything", "arguments": {}}'
    assert parse_text_tool_calls(text, KNOWN) == (text, [])
    assert parse_text_tool_calls("just words", KNOWN) == ("just words", [])


def test_finish_recovers_calls_only_when_tools_offered():
    tools = [{"type": "function", "function": {"name": "read_file"}}]
    turn = LLMClient._finish(AssistantTurn(content='<tool_call>{"name":"read_file","arguments":{"path":"x"}}</tool_call>'), tools)
    assert turn.recovered_tool_calls and turn.tool_calls
    turn = LLMClient._finish(AssistantTurn(content='{"name":"read_file","arguments":{}}'), None)
    assert not turn.tool_calls


def test_leaked_markup_is_stripped_from_tool_calls():
    from dcode.llm import clean_arguments, clean_tool_name

    known = ["git_diff", "git_status", "read_file"]
    assert clean_tool_name("git_diff</｜DSML｜ parameter>\n</｜DSML｜ invoke>", known) == "git_diff"
    assert clean_tool_name("  read_file ", known) == "read_file"
    assert clean_tool_name("mystery", known) == "mystery"
    assert clean_arguments('junk {"path": "a"} more junk') == '{"path": "a"}'
    assert clean_arguments("") == "{}"
    tools = [{"type": "function", "function": {"name": n}} for n in known]
    turn = LLMClient._finish(AssistantTurn(tool_calls=[
        {"id": "c1", "type": "function", "function": {"name": "git_diff</｜DSML｜ parameter>", "arguments": "{}"}}]), tools)
    assert turn.tool_calls[0]["function"]["name"] == "git_diff"


def test_gemma_thought_tokens_never_reach_the_answer():
    assert strip_thinking("<|channel>thought\nplan<channel|>Answer") == "Answer"
    assert strip_thinking("<channel|>I have implemented it.") == "I have implemented it."  # opening token eaten
    assert strip_thinking("<|channel>thought\nnever closed") == ""
    turn = LLMClient._finish(AssistantTurn(content='<|channel>thought\nlook first<channel|>call:read_file{path:<|"|>x<|"|>}'
                                                   "<tool_call|>"), [{"function": {"name": "read_file"}}])
    assert turn.content == "" and turn.reasoning == "look first"
    assert json.loads(turn.tool_calls[0]["function"]["arguments"]) == {"path": "x"}


def test_broken_arguments_never_go_back_to_the_server():
    """long-build-tool on diffusiongemma: vLLM parses them for the template, 400 on every request, task dead."""
    client = LLMClient(make_config(model="some-model"))
    good = {"id": "a", "function": {"name": "read_file", "arguments": '{"path": "x"}'}}
    broken = {"id": "b", "function": {"name": "write_file", "arguments": '{"path": "x", "content": "cut off'}}
    listed = {"id": "c", "function": {"name": "write_file", "arguments": "[1]"}}
    stored = [{"role": "assistant", "content": "", "tool_calls": [good, broken, listed]}]
    sent, _ = client._prepare(stored, None)
    assert [c["function"]["arguments"] for c in sent[0]["tool_calls"]] == ['{"path": "x"}', "{}", "{}"]
    assert broken["function"]["arguments"].endswith("cut off")  # a copy: the stored history is not touched
    clean = [{"role": "assistant", "content": "", "tool_calls": [good]}]
    assert client._prepare(clean, None)[0] is clean  # nothing to fix, nothing copied
