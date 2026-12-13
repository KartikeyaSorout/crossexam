from __future__ import annotations

from .models import PresetItem

PRESETS: list[PresetItem] = [
    PresetItem(
        id="dsa-binary-search",
        title="DSA Lab: Binary Search & Edge Cases",
        subtitle="Python · Loop invariants, boundary checks & mid calculation",
        mode="code",
        language="python",
        content='''def binary_search(nums: list[int], target: int) -> int:
    left = 0
    right = len(nums) - 1

    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    return -1


if __name__ == "__main__":
    arr = [2, 5, 8, 12, 16, 23, 38]
    print("Find 23:", binary_search(arr, 23))
    print("Find 2 (first):", binary_search(arr, 2))
    print("Find 38 (last):", binary_search(arr, 38))
    print("Find 9 (missing):", binary_search(arr, 9))
    print("Single element:", binary_search([7], 7))
''',
    ),
    PresetItem(
        id="python-lru-recursion",
        title="Recursion & Memoization: Staircase DP",
        subtitle="Python · Base cases, mutable default trap & time complexity",
        mode="code",
        language="python",
        content='''def count_ways(n: int, memo: dict[int, int] | None = None) -> int:
    if memo is None:
        memo = {}
    if n < 0:
        return 0
    if n == 0:
        return 1
    if n in memo:
        return memo[n]

    memo[n] = count_ways(n - 1, memo) + count_ways(n - 2, memo)
    return memo[n]


if __name__ == "__main__":
    for steps in [0, 1, 2, 4, 6]:
        print(f"n={steps} -> {count_ways(steps)} ways")
''',
    ),
    PresetItem(
        id="os-dbms-viva-notes",
        title="OS & DBMS Viva: Deadlocks & B+ Tree Indexing",
        subtitle="Lecture Notes · Coffman conditions, Banker's algorithm & ACID isolation",
        mode="notes",
        language="text",
        content='''Unit 3 Viva Notes — Operating Systems & DBMS

1. Deadlock & Coffman Conditions
A deadlock occurs when a set of processes is permanently blocked because each process holds a resource and waits for another resource held by another process in the set.
Four necessary conditions (Coffman):
- Mutual Exclusion: At least one resource must be held in a non-shareable mode.
- Hold and Wait: A process holds at least one resource while waiting to acquire additional resources.
- No Preemption: Resources cannot be forcibly taken away; they must be released voluntarily.
- Circular Wait: A closed chain of processes exists where each waits for a resource held by the next.

Banker's Algorithm checks for a "safe state" before granting a resource request. A safe state guarantees there exists at least one execution sequence where all processes can finish without deadlock. Note: an unsafe state is NOT necessarily deadlocked, it merely risks deadlock if processes request their maximum remaining need.

2. B+ Tree Indexing vs Hash Indexing
DBMS engines use B+ Trees for primary and secondary indexes because:
- All actual record pointers (or data rows in clustered indexes) live in leaf nodes, which are linked sequentially via sibling pointers.
- Internal nodes store only routing keys, maximizing fan-out and keeping tree height shallow (typically 3-4 levels even for millions of rows).
- Supports efficient range queries (e.g., WHERE salary BETWEEN 50000 AND 90000) via leaf traversal, whereas hash indexes only support equality lookups (=).

3. Transaction Isolation & Phantom Reads
- Dirty Read: Reading uncommitted changes from another transaction that may later roll back.
- Non-Repeatable Read: Re-reading the same row within one transaction yields different values due to a concurrent committed UPDATE.
- Phantom Read: Re-executing a range query returns new rows inserted by a concurrent committed transaction (prevented by gap/next-key locks or Serializable isolation).
''',
    ),
]
