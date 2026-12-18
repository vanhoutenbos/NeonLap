"""Similarity check: reject candidates whose corner sequence is too similar
    to any track from the last ~60 days."""
from typing import List


def sequence_similarity(corner_seq: List[str], past_seqs: List[List[str]]) -> float:
    """Return similarity score (0..1) between corner_seq and past sequences.
    Uses Jaccard-like overlap and sequence alignment.
    """
    best = 0.0
    for past in past_seqs:
        # Jaccard index for multiset overlap
        set_a = set(corner_seq)
        set_b = set(past)
        inter = len(set_a & set_b)
        union = len(set_a | set_b)
        jaccard = inter / max(union, 1)
        # Length similarity
        len_sim = 1.0 - abs(len(corner_seq) - len(past)) / max(len(corner_seq), len(past), 1)
        # Weighted combination
        score = 0.65 * jaccard + 0.35 * len_sim
        best = max(best, score)
    return best


def is_too_similar(corner_seq: List[str], past_seqs: List[List[str]],
                    threshold: float = 0.7) -> bool:
    return sequence_similarity(corner_seq, past_seqs) >= threshold
