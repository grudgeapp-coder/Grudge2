#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App
Testing the new Match Results Viewer endpoint: GET /api/matches/{match_id}/result
"""

import requests
import json
import time
from datetime import datetime, timedelta

# Configuration
BASE_URL = "https://pickleplay-15.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.errors = []
    
    def success(self, message):
        self.passed += 1
        print(f"✅ {message}")
    
    def failure(self, message):
        self.failed += 1
        self.errors.append(message)
        print(f"❌ {message}")
    
    def summary(self):
        total = self.passed + self.failed
        print(f"\n🎯 TEST SUMMARY: {self.passed}/{total} tests passed")
        if self.errors:
            print("\n❌ FAILED TESTS:")
            for error in self.errors:
                print(f"  - {error}")
        return self.failed == 0

def make_request(method, endpoint, data=None, headers=None, auth_token=None):
    """Make HTTP request with proper error handling"""
    url = f"{BASE_URL}{endpoint}"
    request_headers = HEADERS.copy()
    
    if headers:
        request_headers.update(headers)
    
    if auth_token:
        request_headers["Authorization"] = f"Bearer {auth_token}"
    
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=request_headers)
        elif method.upper() == "POST":
            response = requests.post(url, json=data, headers=request_headers)
        elif method.upper() == "PUT":
            response = requests.put(url, json=data, headers=request_headers)
        elif method.upper() == "DELETE":
            response = requests.delete(url, headers=request_headers)
        else:
            raise ValueError(f"Unsupported method: {method}")
        
        return response
    except requests.exceptions.RequestException as e:
        print(f"❌ Request failed: {e}")
        return None

def test_match_results_viewer():
    """Test the new Match Results Viewer endpoint with complete E2E workflow"""
    results = TestResults()
    
    print("🎯 TESTING MATCH RESULTS VIEWER ENDPOINT")
    print("=" * 60)
    
    # Test data with unique timestamps to avoid conflicts
    timestamp = int(time.time())
    
    # Step 1: Register two users
    print("\n📝 Step 1: Register two users")
    
    user1_data = {
        "email": f"alice_match_{timestamp}@test.com",
        "password": "password123",
        "name": "Alice Match Player",
        "dupr_rating": 4.5
    }
    
    user2_data = {
        "email": f"bob_match_{timestamp}@test.com", 
        "password": "password123",
        "name": "Bob Match Player",
        "dupr_rating": 4.0
    }
    
    # Register User 1
    response1 = make_request("POST", "/auth/register", user1_data)
    if response1 and response1.status_code == 200:
        user1_token = response1.json()["session_token"]
        user1_id = response1.json()["user_id"]
        results.success("User 1 (Alice) registered successfully")
    else:
        results.failure(f"User 1 registration failed: {response1.status_code if response1 else 'No response'}")
        return results.summary()
    
    # Register User 2
    response2 = make_request("POST", "/auth/register", user2_data)
    if response2 and response2.status_code == 200:
        user2_token = response2.json()["session_token"]
        user2_id = response2.json()["user_id"]
        results.success("User 2 (Bob) registered successfully")
    else:
        results.failure(f"User 2 registration failed: {response2.status_code if response2 else 'No response'}")
        return results.summary()
    
    # Step 2: Create two teams
    print("\n🏆 Step 2: Create two teams")
    
    # Create Team Alpha (User 1)
    team1_data = {"name": f"Team Alpha {timestamp}"}
    response = make_request("POST", "/teams", team1_data, auth_token=user1_token)
    if response and response.status_code == 200:
        team1_id = response.json()["team_id"]
        team1_invite = response.json()["invite_code"]
        results.success(f"Team Alpha created with ID: {team1_id}")
    else:
        results.failure(f"Team Alpha creation failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Create Team Beta (User 2)
    team2_data = {"name": f"Team Beta {timestamp}"}
    response = make_request("POST", "/teams", team2_data, auth_token=user2_token)
    if response and response.status_code == 200:
        team2_id = response.json()["team_id"]
        team2_invite = response.json()["invite_code"]
        results.success(f"Team Beta created with ID: {team2_id}")
    else:
        results.failure(f"Team Beta creation failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 3: Create league with Team Alpha
    print("\n🏟️ Step 3: Create league with Team Alpha")
    
    league_data = {
        "name": f"Match Results Test League {timestamp}",
        "team_id": team1_id
    }
    response = make_request("POST", "/leagues", league_data, auth_token=user1_token)
    if response and response.status_code == 200:
        league_id = response.json()["league_id"]
        league_invite = response.json()["invite_code"]
        results.success(f"League created with ID: {league_id}, invite: {league_invite}")
    else:
        results.failure(f"League creation failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 4: Team Beta joins league
    print("\n🤝 Step 4: Team Beta joins league and gets approved")
    
    # Team Beta requests to join league
    join_data = {
        "invite_code": league_invite,
        "team_id": team2_id
    }
    response = make_request("POST", "/leagues/join-request", join_data, auth_token=user2_token)
    if response and response.status_code == 200:
        results.success("Team Beta requested to join league")
    else:
        results.failure(f"League join request failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Alice (Team Alpha admin) approves the request
    response = make_request("GET", f"/leagues/{league_id}/join-requests", auth_token=user1_token)
    if response and response.status_code == 200:
        requests_list = response.json()
        if requests_list:
            request_id = requests_list[0]["request_id"]
            approve_data = {"action": "approve"}
            response = make_request("POST", f"/leagues/{league_id}/join-requests/{request_id}/respond", 
                                  approve_data, auth_token=user1_token)
            if response and response.status_code == 200:
                results.success("Team Beta join request approved")
            else:
                results.failure(f"Join request approval failed: {response.status_code if response else 'No response'}")
                return results.summary()
        else:
            results.failure("No join requests found")
            return results.summary()
    else:
        results.failure(f"Failed to get join requests: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 5: Create season with round-robin matches
    print("\n🏅 Step 5: Create season with round-robin matches")
    
    season_data = {
        "name": f"Test Season {timestamp}",
        "rounds_robin": 1,
        "doubles_per_match": 2,
        "singles_per_match": 1,
        "points_to_win": 11,
        "sets_to_win": 1
    }
    response = make_request("POST", f"/leagues/{league_id}/seasons", season_data, auth_token=user1_token)
    if response and response.status_code == 200:
        season_id = response.json()["season_id"]
        matches = response.json().get("matches", [])
        results.success(f"Season created with {len(matches)} matches")
        
        if matches:
            match_id = matches[0]
            results.success(f"First match ID: {match_id}")
        else:
            results.failure("No matches generated in season")
            return results.summary()
    else:
        results.failure(f"Season creation failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 6: Submit match scores
    print("\n⚽ Step 6: Submit match scores for the match")
    
    # First, get the match details
    response = make_request("GET", f"/matches/{match_id}", auth_token=user1_token)
    if response and response.status_code == 200:
        match_data = response.json()
        results.success("Retrieved match details")
    else:
        results.failure(f"Failed to get match details: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Submit scores (Alice submits for Team Alpha)
    score_data = {
        "games": [
            {
                "game_id": "game_1",
                "game_type": "doubles",
                "home_players": [user1_id],  # Alice
                "away_players": [user2_id],  # Bob
                "home_score": 11,
                "away_score": 5,
                "sets": [{"home": 11, "away": 5}]
            },
            {
                "game_id": "game_2", 
                "game_type": "doubles",
                "home_players": [user1_id],  # Alice
                "away_players": [user2_id],  # Bob
                "home_score": 11,
                "away_score": 8,
                "sets": [{"home": 11, "away": 8}]
            },
            {
                "game_id": "game_3",
                "game_type": "singles", 
                "home_players": [user1_id],  # Alice
                "away_players": [user2_id],  # Bob
                "home_score": 7,
                "away_score": 11,
                "sets": [{"home": 7, "away": 11}]
            }
        ],
        "home_final_score": 2,  # Team Alpha won 2 games
        "away_final_score": 1,  # Team Beta won 1 game
        "winner_team_id": team1_id  # Team Alpha wins
    }
    
    response = make_request("POST", f"/matches/{match_id}/score", score_data, auth_token=user1_token)
    if response and response.status_code == 200:
        results.success("Match scores submitted successfully")
    else:
        results.failure(f"Score submission failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 7: Confirm match scores with opposing team
    print("\n✅ Step 7: Confirm match scores with opposing team")
    
    confirm_data = {"action": "confirm"}
    response = make_request("POST", f"/matches/{match_id}/confirm-score", confirm_data, auth_token=user2_token)
    if response and response.status_code == 200:
        results.success("Match scores confirmed by opposing team")
    else:
        results.failure(f"Score confirmation failed: {response.status_code if response else 'No response'}")
        return results.summary()
    
    # Step 8: Test the Match Results Viewer endpoint
    print("\n🎯 Step 8: Test GET /api/matches/{match_id}/result endpoint")
    
    response = make_request("GET", f"/matches/{match_id}/result", auth_token=user1_token)
    if response and response.status_code == 200:
        result_data = response.json()
        results.success("Match results endpoint responded successfully")
        
        # Verify required fields are present
        required_fields = [
            "match_id", "home_team_id", "away_team_id", "home_team_name", "away_team_name",
            "home_final_score", "away_final_score", "winner_team_id", "score_confirmed", 
            "games", "season_name", "sets_to_win", "points_to_win"
        ]
        
        for field in required_fields:
            if field in result_data:
                results.success(f"Required field '{field}' present in response")
            else:
                results.failure(f"Required field '{field}' missing from response")
        
        # Verify data correctness
        if result_data.get("match_id") == match_id:
            results.success("Match ID matches request")
        else:
            results.failure(f"Match ID mismatch: expected {match_id}, got {result_data.get('match_id')}")
        
        if result_data.get("home_team_name") == f"Team Alpha {timestamp}":
            results.success("Home team name correct")
        else:
            results.failure(f"Home team name incorrect: {result_data.get('home_team_name')}")
        
        if result_data.get("away_team_name") == f"Team Beta {timestamp}":
            results.success("Away team name correct")
        else:
            results.failure(f"Away team name incorrect: {result_data.get('away_team_name')}")
        
        if result_data.get("score_confirmed") == True:
            results.success("Score confirmation status correct")
        else:
            results.failure(f"Score confirmation incorrect: {result_data.get('score_confirmed')}")
        
        if result_data.get("home_final_score") == 2:
            results.success("Home final score correct (2)")
        else:
            results.failure(f"Home final score incorrect: {result_data.get('home_final_score')}")
        
        if result_data.get("away_final_score") == 1:
            results.success("Away final score correct (1)")
        else:
            results.failure(f"Away final score incorrect: {result_data.get('away_final_score')}")
        
        if result_data.get("winner_team_id") == team1_id:
            results.success("Winner team ID correct (Team Alpha)")
        else:
            results.failure(f"Winner team ID incorrect: {result_data.get('winner_team_id')}")
        
        if result_data.get("season_name") == f"Test Season {timestamp}":
            results.success("Season name correct")
        else:
            results.failure(f"Season name incorrect: {result_data.get('season_name')}")
        
        # Verify games array structure
        games = result_data.get("games", [])
        if len(games) == 3:
            results.success("Correct number of games (3)")
        else:
            results.failure(f"Incorrect number of games: expected 3, got {len(games)}")
        
        # Check first game structure
        if games:
            game1 = games[0]
            game_fields = ["game_id", "game_type", "home_players", "away_players", "home_score", "away_score", "sets"]
            
            for field in game_fields:
                if field in game1:
                    results.success(f"Game field '{field}' present")
                else:
                    results.failure(f"Game field '{field}' missing")
            
            # Check player name enrichment
            home_players = game1.get("home_players", [])
            if home_players and len(home_players) > 0:
                player = home_players[0]
                if "name" in player and player["name"] == "Alice Match Player":
                    results.success("Player names enriched correctly")
                else:
                    results.failure(f"Player name enrichment failed: {player.get('name')}")
            else:
                results.failure("No home players found in game")
        
        print(f"\n📊 MATCH RESULT DATA:")
        print(json.dumps(result_data, indent=2))
        
    else:
        results.failure(f"Match results endpoint failed: {response.status_code if response else 'No response'}")
        if response:
            print(f"Response: {response.text}")
    
    return results.summary()

if __name__ == "__main__":
    print("🚀 STARTING MATCH RESULTS VIEWER ENDPOINT TESTING")
    print("=" * 60)
    
    success = test_match_results_viewer()
    
    if success:
        print("\n🎉 ALL TESTS PASSED! Match Results Viewer endpoint is working correctly.")
    else:
        print("\n💥 SOME TESTS FAILED! Check the errors above.")
    
    exit(0 if success else 1)