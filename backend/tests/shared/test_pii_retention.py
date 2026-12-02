"""Unit tests for biometric scrub and profile erasure helpers."""

from types import SimpleNamespace

from app.shared.pii_retention import scrub_session_biometrics


def test_scrub_session_biometrics_clears_id_image():
    session = SimpleNamespace(id_card_image_b64="ZmFrZS1pZA==")
    assert scrub_session_biometrics(session) is True
    assert session.id_card_image_b64 is None


def test_scrub_session_biometrics_noop_when_already_empty():
    session = SimpleNamespace(id_card_image_b64=None)
    assert scrub_session_biometrics(session) is False
