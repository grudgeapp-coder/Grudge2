#!/usr/bin/env python3
"""
Test script to verify the inter-team chat reference_id parsing logic
"""

def parse_interteam_reference_id(reference_id):
    """Parse inter-team reference_id using the new logic"""
    if not reference_id.startswith("interteam_"):
        raise ValueError("Invalid inter-team chat reference")
    
    # Remove "interteam_" prefix and split by "_team_" to handle team IDs with underscores
    remaining = reference_id[len("interteam_"):]  # e.g., "team_xxx_team_yyy"
    
    # Split on "_team_" pattern (but keep "team_" prefix for second ID)
    team_split = remaining.split("_team_")
    if len(team_split) != 2:
        raise ValueError("Invalid inter-team chat reference format")
    
    team_id_1 = team_split[0]  # Already has format "team_xxx" if first
    team_id_2 = "team_" + team_split[1]  # Add back "team_" prefix
    
    # Handle case where first part doesn't start with team_
    if not team_id_1.startswith("team_"):
        team_id_1 = "team_" + team_id_1
    
    return team_id_1, team_id_2

def test_parsing():
    """Test various reference_id formats"""
    test_cases = [
        ("interteam_team_5cc432ff_team_67062b01", ("team_5cc432ff", "team_67062b01")),
        ("interteam_team_abc123_team_def456", ("team_abc123", "team_def456")),
        ("interteam_team_with_underscores_team_another_team", ("team_with_underscores", "team_another_team")),
    ]
    
    print("Testing inter-team reference_id parsing:")
    print("=" * 50)
    
    for reference_id, expected in test_cases:
        try:
            result = parse_interteam_reference_id(reference_id)
            status = "✓ PASS" if result == expected else "✗ FAIL"
            print(f"{status} {reference_id}")
            print(f"  Expected: {expected}")
            print(f"  Got:      {result}")
            print()
        except Exception as e:
            print(f"✗ ERROR {reference_id}: {e}")
            print()

if __name__ == "__main__":
    test_parsing()