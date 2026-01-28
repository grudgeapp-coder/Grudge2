#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App
Tests new features: Practice with Enhanced Location and Match Result Notifications to ALL League Members
"""

import requests
import json
import time
from datetime import datetime, timedelta
from typing import Dict, Any, Optional

# Get backend URL from frontend env
BACKEND_URL = "https://picklesquad.preview.emergentagent.com/api"

class TestResults:
    def __init__(self):
        self.results = []
        self.failed_tests = []
    
    def add_result(self, test_name: str, success: bool, message: str, details: str = ""):
        result = {
            "test": test_name,
            "success": success,
            "message": message,
            "details": details
        }
        self.results.append(result)
        if not success:
            self.failed_tests.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details and not success:
            print(f"   Details: {details}")
    
    def print_summary(self):
        total = len(self.results)
        passed = total - len(self.failed_tests)
        print(f"\n{'='*60}")
        print(f"TEST SUMMARY: {passed}/{total} tests passed")
        print(f"{'='*60}")
        
        if self.failed_tests:
            print("\nFAILED TESTS:")
            for test in self.failed_tests:
                print(f"❌ {test['test']}: {test['message']}")
                if test['details']:
                    print(f"   {test['details']}")

def make_request(method: str, endpoint: str, data: Dict = None, headers: Dict = None, token: str = None) -> Dict[str, Any]:
    """Make HTTP request with proper error handling"""
    url = f"{BACKEND_URL}{endpoint}"
    
    request_headers = {"Content-Type": "application/json"}
    if headers:
        request_headers.update(headers)
    if token:
        request_headers["Authorization"] = f"Bearer {token}"
    
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=request_headers, timeout=30)
        elif method.upper() == "POST":
            response = requests.post(url, json=data, headers=request_headers, timeout=30)
        elif method.upper() == "PUT":
            response = requests.put(url, json=data, headers=request_headers, timeout=30)
        elif method.upper() == "DELETE":
            response = requests.delete(url, headers=request_headers, timeout=30)
        else:
            return {"success": False, "error": f"Unsupported method: {method}"}
        
        result = {
            "success": response.status_code < 400,
            "status_code": response.status_code,
            "url": url,
            "method": method.upper()
        }
        
        try:
            result["data"] = response.json()
        except:
            result["data"] = response.text
        
        return result
        
    except requests.exceptions.RequestException as e:
        return {
            "success": False,
            "error": str(e),
            "url": url,
            "method": method.upper()
        }

def test_team_join_request_workflow():
    """Test the complete team join request workflow"""
    results = TestResults()
    
    print("🧪 TESTING TEAM JOIN REQUEST WORKFLOW")
    print("="*50)
    
    # Step 1: Register User A and create Team Alpha
    print("\n📝 Step 1: Register User A and create Team Alpha")
    
    user_a_data = {
        "email": "alice.captain@picklesquad.com",
        "password": "SecurePass123!",
        "name": "Alice Captain"
    }
    
    response = make_request("POST", "/auth/register", user_a_data)
    if response["success"]:
        user_a_token = response["data"]["session_token"]
        user_a_id = response["data"]["user_id"]
        results.add_result("User A Registration", True, "Alice registered successfully")
    else:
        results.add_result("User A Registration", False, "Failed to register Alice", 
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Create Team Alpha
    team_data = {"name": "Team Alpha"}
    response = make_request("POST", "/teams", team_data, token=user_a_token)
    if response["success"]:
        team_alpha_id = response["data"]["team_id"]
        team_alpha_invite = response["data"]["invite_code"]
        results.add_result("Team Alpha Creation", True, f"Team created with invite code: {team_alpha_invite}")
    else:
        results.add_result("Team Alpha Creation", False, "Failed to create Team Alpha",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 2: Register User B
    print("\n📝 Step 2: Register User B")
    
    user_b_data = {
        "email": "bob.player@picklesquad.com", 
        "password": "SecurePass123!",
        "name": "Bob Player"
    }
    
    response = make_request("POST", "/auth/register", user_b_data)
    if response["success"]:
        user_b_token = response["data"]["session_token"]
        user_b_id = response["data"]["user_id"]
        results.add_result("User B Registration", True, "Bob registered successfully")
    else:
        results.add_result("User B Registration", False, "Failed to register Bob",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 3: User B requests to join Team Alpha
    print("\n📝 Step 3: User B requests to join Team Alpha")
    
    join_request_data = {"invite_code": team_alpha_invite}
    response = make_request("POST", "/teams/join-request", join_request_data, token=user_b_token)
    if response["success"]:
        results.add_result("Team Join Request", True, "Bob's join request sent successfully")
    else:
        results.add_result("Team Join Request", False, "Failed to send join request",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 4: Verify User A can see the pending request
    print("\n📝 Step 4: Verify User A can see pending requests")
    
    response = make_request("GET", f"/teams/{team_alpha_id}/join-requests", token=user_a_token)
    if response["success"] and response["data"]:
        join_requests = response["data"]
        if len(join_requests) > 0:
            request_id = join_requests[0]["request_id"]
            requester_name = join_requests[0]["user_name"]
            results.add_result("View Pending Requests", True, f"Found join request from {requester_name}")
        else:
            results.add_result("View Pending Requests", False, "No pending requests found")
            return results
    else:
        results.add_result("View Pending Requests", False, "Failed to retrieve join requests",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 5: User A approves the request
    print("\n📝 Step 5: User A approves the join request")
    
    approve_data = {"action": "approve"}
    response = make_request("POST", f"/teams/{team_alpha_id}/join-requests/{request_id}/respond", 
                          approve_data, token=user_a_token)
    if response["success"]:
        results.add_result("Approve Join Request", True, "Join request approved successfully")
    else:
        results.add_result("Approve Join Request", False, "Failed to approve join request",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 6: Verify User B is now a member of the team
    print("\n📝 Step 6: Verify User B is now a team member")
    
    response = make_request("GET", f"/teams/{team_alpha_id}", token=user_a_token)
    if response["success"]:
        team_data = response["data"]
        members = team_data.get("members", [])
        user_b_member = next((m for m in members if m["user_id"] == user_b_id), None)
        
        if user_b_member:
            results.add_result("Verify Team Membership", True, f"Bob is now a member with role: {user_b_member['role']}")
        else:
            results.add_result("Verify Team Membership", False, "Bob is not found in team members")
    else:
        results.add_result("Verify Team Membership", False, "Failed to retrieve team data",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    # Step 7: Check notifications for User A (team admin should receive join request notification)
    print("\n📝 Step 7: Check notifications for User A")
    
    response = make_request("GET", "/notifications", token=user_a_token)
    if response["success"]:
        notifications = response["data"]
        join_notifications = [n for n in notifications if n["type"] == "join_request" and team_alpha_id in str(n.get("data", {}))]
        
        if join_notifications:
            results.add_result("Team Admin Notifications", True, f"Found {len(join_notifications)} join request notification(s)")
        else:
            results.add_result("Team Admin Notifications", False, "No join request notifications found for team admin")
    else:
        results.add_result("Team Admin Notifications", False, "Failed to retrieve notifications",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    # Step 8: Check notifications for User B (should receive approval notification)
    print("\n📝 Step 8: Check notifications for User B")
    
    response = make_request("GET", "/notifications", token=user_b_token)
    if response["success"]:
        notifications = response["data"]
        approval_notifications = [n for n in notifications if n["type"] == "join_request" and "approved" in n.get("title", "").lower()]
        
        if approval_notifications:
            results.add_result("User B Approval Notifications", True, f"Found {len(approval_notifications)} approval notification(s)")
        else:
            results.add_result("User B Approval Notifications", False, "No approval notifications found for User B")
    else:
        results.add_result("User B Approval Notifications", False, "Failed to retrieve User B notifications",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    return results, {
        "user_a_token": user_a_token,
        "user_a_id": user_a_id,
        "team_alpha_id": team_alpha_id,
        "team_alpha_invite": team_alpha_invite
    }

def test_league_join_request_workflow(team_context):
    """Test the complete league join request workflow"""
    results = TestResults()
    
    print("\n\n🧪 TESTING LEAGUE JOIN REQUEST WORKFLOW")
    print("="*50)
    
    user_a_token = team_context["user_a_token"]
    user_a_id = team_context["user_a_id"]
    team_alpha_id = team_context["team_alpha_id"]
    
    # Step 1: Create a league with User A's team
    print("\n📝 Step 1: Create league with Team Alpha")
    
    league_data = {"name": "Elite Pickleball League", "team_id": team_alpha_id}
    response = make_request("POST", "/leagues", league_data, token=user_a_token)
    if response["success"]:
        league_id = response["data"]["league_id"]
        league_invite = response["data"]["invite_code"]
        results.add_result("League Creation", True, f"League created with invite code: {league_invite}")
    else:
        results.add_result("League Creation", False, "Failed to create league",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 2: Register User C and create Team Beta
    print("\n📝 Step 2: Register User C and create Team Beta")
    
    user_c_data = {
        "email": "charlie.leader@picklesquad.com",
        "password": "SecurePass123!",
        "name": "Charlie Leader"
    }
    
    response = make_request("POST", "/auth/register", user_c_data)
    if response["success"]:
        user_c_token = response["data"]["session_token"]
        user_c_id = response["data"]["user_id"]
        results.add_result("User C Registration", True, "Charlie registered successfully")
    else:
        results.add_result("User C Registration", False, "Failed to register Charlie",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Create Team Beta
    team_beta_data = {"name": "Team Beta"}
    response = make_request("POST", "/teams", team_beta_data, token=user_c_token)
    if response["success"]:
        team_beta_id = response["data"]["team_id"]
        results.add_result("Team Beta Creation", True, "Team Beta created successfully")
    else:
        results.add_result("Team Beta Creation", False, "Failed to create Team Beta",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 3: User C's team requests to join the league
    print("\n📝 Step 3: Team Beta requests to join league")
    
    league_join_data = {"invite_code": league_invite, "team_id": team_beta_id}
    response = make_request("POST", "/leagues/join-request", league_join_data, token=user_c_token)
    if response["success"]:
        results.add_result("League Join Request", True, "Team Beta's league join request sent successfully")
    else:
        results.add_result("League Join Request", False, "Failed to send league join request",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 4: Verify User A (league manager) can see the pending request
    print("\n📝 Step 4: Verify User A can see pending league requests")
    
    response = make_request("GET", f"/leagues/{league_id}/join-requests", token=user_a_token)
    if response["success"] and response["data"]:
        league_requests = response["data"]
        if len(league_requests) > 0:
            league_request_id = league_requests[0]["request_id"]
            team_name = league_requests[0]["team_name"]
            results.add_result("View Pending League Requests", True, f"Found league join request from {team_name}")
        else:
            results.add_result("View Pending League Requests", False, "No pending league requests found")
            return results
    else:
        results.add_result("View Pending League Requests", False, "Failed to retrieve league join requests",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 5: User A approves the league join request
    print("\n📝 Step 5: User A approves the league join request")
    
    approve_data = {"action": "approve"}
    response = make_request("POST", f"/leagues/{league_id}/join-requests/{league_request_id}/respond",
                          approve_data, token=user_a_token)
    if response["success"]:
        results.add_result("Approve League Join Request", True, "League join request approved successfully")
    else:
        results.add_result("Approve League Join Request", False, "Failed to approve league join request",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
        return results
    
    # Step 6: Verify Team Beta is now part of the league
    print("\n📝 Step 6: Verify Team Beta is now in the league")
    
    response = make_request("GET", f"/leagues/{league_id}", token=user_a_token)
    if response["success"]:
        league_data = response["data"]
        teams = league_data.get("teams", [])
        team_beta_in_league = next((t for t in teams if t["team_id"] == team_beta_id), None)
        
        if team_beta_in_league:
            results.add_result("Verify League Membership", True, f"Team Beta is now in the league")
        else:
            results.add_result("Verify League Membership", False, "Team Beta is not found in league teams")
    else:
        results.add_result("Verify League Membership", False, "Failed to retrieve league data",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    # Step 7: Check notifications for User A (league manager should receive league join request notification)
    print("\n📝 Step 7: Check league join notifications for User A")
    
    response = make_request("GET", "/notifications", token=user_a_token)
    if response["success"]:
        notifications = response["data"]
        league_notifications = [n for n in notifications if n["type"] == "league_join" and league_id in str(n.get("data", {}))]
        
        if league_notifications:
            results.add_result("League Manager Notifications", True, f"Found {len(league_notifications)} league join notification(s)")
        else:
            results.add_result("League Manager Notifications", False, "No league join notifications found for league manager")
    else:
        results.add_result("League Manager Notifications", False, "Failed to retrieve league manager notifications",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    # Step 8: Check notifications for User C (should receive league approval notification)
    print("\n📝 Step 8: Check league approval notifications for User C")
    
    response = make_request("GET", "/notifications", token=user_c_token)
    if response["success"]:
        notifications = response["data"]
        approval_notifications = [n for n in notifications if n["type"] == "league_join" and "approved" in n.get("title", "").lower()]
        
        if approval_notifications:
            results.add_result("User C League Approval Notifications", True, f"Found {len(approval_notifications)} league approval notification(s)")
        else:
            results.add_result("User C League Approval Notifications", False, "No league approval notifications found for User C")
    else:
        results.add_result("User C League Approval Notifications", False, "Failed to retrieve User C notifications",
                         f"Status: {response.get('status_code')}, Error: {response.get('data', response.get('error'))}")
    
    return results

def test_practice_with_enhanced_location():
    """Test practice creation with location_name and location_address fields"""
    print("\n🧪 TESTING PRACTICE WITH ENHANCED LOCATION")
    print("-" * 50)
    
    results = TestResults()
    
    try:
        # Register user
        user_data = {
            "email": f"alice.practice.{int(time.time())}@test.com",
            "password": "password123",
            "name": "Alice Practice",
            "dupr_rating": 4.5
        }
        
        response = make_request("POST", "/auth/register", user_data)
        if not response.get("success"):
            results.add_result("User Registration", False, "Failed to register user", response.get("error", ""))
            return results, None
        
        token = response["data"]["session_token"]
        results.add_result("User Registration", True, "User registered successfully")
        
        # Create team
        team_data = {"name": "Practice Team Alpha"}
        response = make_request("POST", "/teams", team_data, token=token)
        if not response.get("success"):
            results.add_result("Team Creation", False, "Failed to create team", response.get("error", ""))
            return results, None
        
        team_id = response["data"]["team_id"]
        results.add_result("Team Creation", True, "Team created successfully")
        
        # Create practice with enhanced location fields
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        practice_data = {
            "date": tomorrow,
            "time": "10:00 AM",
            "location": "Near the main entrance",
            "location_name": "Central Park Tennis Courts",
            "location_address": "123 Central Park West, New York, NY 10023",
            "max_participants": 8
        }
        
        response = make_request("POST", f"/teams/{team_id}/practices", practice_data, token=token)
        if not response.get("success"):
            results.add_result("Practice Creation with Location", False, "Failed to create practice", response.get("error", ""))
            return results, None
        
        practice = response["data"]
        results.add_result("Practice Creation with Location", True, "Practice created successfully")
        
        # Verify all location fields are present
        required_fields = ["location", "location_name", "location_address"]
        missing_fields = []
        
        for field in required_fields:
            if field not in practice or practice[field] is None:
                missing_fields.append(field)
        
        if missing_fields:
            results.add_result("Location Fields Verification", False, f"Missing fields: {missing_fields}")
            return results, None
        
        # Verify field values
        if practice["location_name"] != practice_data["location_name"]:
            results.add_result("Location Name Verification", False, 
                             f"Expected '{practice_data['location_name']}', got '{practice['location_name']}'")
            return results, None
        
        if practice["location_address"] != practice_data["location_address"]:
            results.add_result("Location Address Verification", False,
                             f"Expected '{practice_data['location_address']}', got '{practice['location_address']}'")
            return results, None
        
        results.add_result("Location Fields Verification", True, "All location fields present and correct")
        results.add_result("Location Name Verification", True, "Location name matches input")
        results.add_result("Location Address Verification", True, "Location address matches input")
        
        return results, {"token": token, "team_id": team_id, "practice": practice}
        
    except Exception as e:
        results.add_result("Practice Enhanced Location Test", False, f"Unexpected error: {str(e)}")
        return results, None

def test_match_result_notifications_to_all_league_members():
    """Test that match result notifications are sent to ALL league members"""
    print("\n🧪 TESTING MATCH RESULT NOTIFICATIONS TO ALL LEAGUE MEMBERS")
    print("-" * 60)
    
    results = TestResults()
    
    try:
        # Step 1: Create two users with teams
        alice_data = {
            "email": f"alice.match.{int(time.time())}@test.com",
            "password": "password123",
            "name": "Alice Match",
            "dupr_rating": 4.5
        }
        
        bob_data = {
            "email": f"bob.match.{int(time.time())}@test.com", 
            "password": "password123",
            "name": "Bob Match",
            "dupr_rating": 4.0
        }
        
        # Register Alice
        response = make_request("POST", "/auth/register", alice_data)
        if not response.get("success"):
            results.add_result("Alice Registration", False, "Failed to register Alice", response.get("error", ""))
            return results
        
        alice_token = response["data"]["session_token"]
        results.add_result("Alice Registration", True, "Alice registered successfully")
        
        # Register Bob
        response = make_request("POST", "/auth/register", bob_data)
        if not response.get("success"):
            results.add_result("Bob Registration", False, "Failed to register Bob", response.get("error", ""))
            return results
        
        bob_token = response["data"]["session_token"]
        results.add_result("Bob Registration", True, "Bob registered successfully")
        
        # Create Alice's team
        alice_team_data = {"name": "Alpha Match Team"}
        response = make_request("POST", "/teams", alice_team_data, token=alice_token)
        if not response.get("success"):
            results.add_result("Alice Team Creation", False, "Failed to create Alice's team", response.get("error", ""))
            return results
        
        alice_team_id = response["data"]["team_id"]
        results.add_result("Alice Team Creation", True, "Alice's team created successfully")
        
        # Create Bob's team
        bob_team_data = {"name": "Beta Match Team"}
        response = make_request("POST", "/teams", bob_team_data, token=bob_token)
        if not response.get("success"):
            results.add_result("Bob Team Creation", False, "Failed to create Bob's team", response.get("error", ""))
            return results
        
        bob_team_id = response["data"]["team_id"]
        results.add_result("Bob Team Creation", True, "Bob's team created successfully")
        
        # Step 2: Create league with Alice's team
        league_data = {"name": "Elite Match League", "team_id": alice_team_id}
        response = make_request("POST", "/leagues", league_data, token=alice_token)
        if not response.get("success"):
            results.add_result("League Creation", False, "Failed to create league", response.get("error", ""))
            return results
        
        league_id = response["data"]["league_id"]
        invite_code = response["data"]["invite_code"]
        results.add_result("League Creation", True, "League created successfully")
        
        # Step 3: Bob's team joins the league
        join_data = {"invite_code": invite_code, "team_id": bob_team_id}
        response = make_request("POST", "/leagues/join-request", join_data, token=bob_token)
        if not response.get("success"):
            results.add_result("League Join Request", False, "Failed to send join request", response.get("error", ""))
            return results
        
        results.add_result("League Join Request", True, "Join request sent successfully")
        
        # Get and approve join request
        response = make_request("GET", f"/leagues/{league_id}/join-requests", token=alice_token)
        if not response.get("success") or not response["data"]:
            results.add_result("Get Join Requests", False, "Failed to get join requests", response.get("error", ""))
            return results
        
        request_id = response["data"][0]["request_id"]
        results.add_result("Get Join Requests", True, "Join requests retrieved successfully")
        
        approve_data = {"action": "approve"}
        response = make_request("POST", f"/leagues/{league_id}/join-requests/{request_id}/respond", approve_data, token=alice_token)
        if not response.get("success"):
            results.add_result("Approve Join Request", False, "Failed to approve join request", response.get("error", ""))
            return results
        
        results.add_result("Approve Join Request", True, "Join request approved successfully")
        
        # Step 4: Create season
        season_data = {
            "name": "Spring Match Season 2025",
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 1
        }
        
        response = make_request("POST", f"/leagues/{league_id}/seasons", season_data, token=alice_token)
        if not response.get("success"):
            results.add_result("Season Creation", False, "Failed to create season", response.get("error", ""))
            return results
        
        season_id = response["data"]["season_id"]
        results.add_result("Season Creation", True, "Season created successfully")
        
        # Step 5: Get matches from season
        response = make_request("GET", f"/seasons/{season_id}/matches", token=alice_token)
        if not response.get("success"):
            results.add_result("Get Season Matches", False, "Failed to get season matches", response.get("error", ""))
            return results
        
        matches = response["data"]
        if not matches:
            results.add_result("Get Season Matches", False, "No matches found in season")
            return results
            
        results.add_result("Get Season Matches", True, f"Retrieved {len(matches)} matches")
        
        # Find match between Alice and Bob's teams
        target_match = None
        for match in matches:
            if ((match["home_team_id"] == alice_team_id and match["away_team_id"] == bob_team_id) or
                (match["home_team_id"] == bob_team_id and match["away_team_id"] == alice_team_id)):
                target_match = match
                break
        
        if not target_match:
            results.add_result("Match Selection", False, "No match found between Alice and Bob's teams")
            return results
        
        match_id = target_match["match_id"]
        home_team_id = target_match["home_team_id"]
        results.add_result("Match Selection", True, "Match found between teams")
        
        # Step 6: Submit match score
        submitter_token = alice_token if home_team_id == alice_team_id else bob_token
        winner_team_id = home_team_id  # Home team wins
        
        score_data = {
            "home_final_score": 3,
            "away_final_score": 1,
            "winner_team_id": winner_team_id
        }
        
        response = make_request("POST", f"/matches/{match_id}/submit-score", score_data, token=submitter_token)
        if not response.get("success"):
            results.add_result("Match Score Submission", False, "Failed to submit match score", response.get("error", ""))
            return results
        
        results.add_result("Match Score Submission", True, "Match score submitted successfully")
        
        # Step 7: Confirm score (by opposing team admin)
        confirmer_token = bob_token if submitter_token == alice_token else alice_token
        
        response = make_request("POST", f"/matches/{match_id}/confirm-score", {}, token=confirmer_token)
        if not response.get("success"):
            results.add_result("Match Score Confirmation", False, "Failed to confirm match score", response.get("error", ""))
            return results
        
        results.add_result("Match Score Confirmation", True, "Match score confirmed successfully")
        
        # Step 8: Verify notifications sent to ALL league members
        # Check Alice's notifications
        response = make_request("GET", "/notifications", token=alice_token)
        if not response.get("success"):
            results.add_result("Alice Notifications Retrieval", False, "Failed to get Alice's notifications", response.get("error", ""))
            return results
        
        alice_notifications = response["data"]
        alice_match_notifications = [n for n in alice_notifications if n.get("type") == "match_result"]
        
        # Check Bob's notifications
        response = make_request("GET", "/notifications", token=bob_token)
        if not response.get("success"):
            results.add_result("Bob Notifications Retrieval", False, "Failed to get Bob's notifications", response.get("error", ""))
            return results
        
        bob_notifications = response["data"]
        bob_match_notifications = [n for n in bob_notifications if n.get("type") == "match_result"]
        
        # Verify both users received match result notifications
        if not alice_match_notifications:
            results.add_result("Alice Match Result Notification", False, "Alice did not receive match result notification")
            return results
        
        if not bob_match_notifications:
            results.add_result("Bob Match Result Notification", False, "Bob did not receive match result notification")
            return results
        
        results.add_result("Alice Notifications Retrieval", True, f"Alice has {len(alice_notifications)} notifications")
        results.add_result("Bob Notifications Retrieval", True, f"Bob has {len(bob_notifications)} notifications")
        results.add_result("Alice Match Result Notification", True, "Alice received match result notification")
        results.add_result("Bob Match Result Notification", True, "Bob received match result notification")
        
        # Verify notification content
        alice_latest = alice_match_notifications[0]
        bob_latest = bob_match_notifications[0]
        
        if alice_latest.get("data", {}).get("match_id") != match_id:
            results.add_result("Alice Notification Content", False, 
                             f"Alice notification match_id mismatch: expected {match_id}, got {alice_latest.get('data', {}).get('match_id')}")
            return results
        
        if bob_latest.get("data", {}).get("match_id") != match_id:
            results.add_result("Bob Notification Content", False,
                             f"Bob notification match_id mismatch: expected {match_id}, got {bob_latest.get('data', {}).get('match_id')}")
            return results
        
        results.add_result("Alice Notification Content", True, "Alice notification contains correct match_id")
        results.add_result("Bob Notification Content", True, "Bob notification contains correct match_id")
        results.add_result("Match Result Notifications to ALL League Members", True, "ALL league members received match result notifications")
        
        return results
        
    except Exception as e:
        results.add_result("Match Result Notifications Test", False, f"Unexpected error: {str(e)}")
        return results

def main():
    """Run all tests including new features"""
    print("🚀 STARTING BACKEND API TESTS FOR NEW FEATURES")
    print("="*60)
    print(f"Backend URL: {BACKEND_URL}")
    print("="*60)
    
    all_results = TestResults()
    
    # Test new features
    print("\n🆕 TESTING NEW FEATURES")
    
    # Test practice with enhanced location
    practice_results, practice_context = test_practice_with_enhanced_location()
    all_results.results.extend(practice_results.results)
    all_results.failed_tests.extend(practice_results.failed_tests)
    
    # Test match result notifications to all league members
    match_results = test_match_result_notifications_to_all_league_members()
    all_results.results.extend(match_results.results)
    all_results.failed_tests.extend(match_results.failed_tests)
    
    # Test existing workflows (if needed)
    print("\n📋 TESTING EXISTING WORKFLOWS")
    
    # Test team join request workflow
    team_results, team_context = test_team_join_request_workflow()
    all_results.results.extend(team_results.results)
    all_results.failed_tests.extend(team_results.failed_tests)
    
    # Test league join request workflow (using context from team workflow)
    if team_context:
        league_results = test_league_join_request_workflow(team_context)
        all_results.results.extend(league_results.results)
        all_results.failed_tests.extend(league_results.failed_tests)
    else:
        print("\n❌ Skipping league workflow tests due to team workflow failures")
    
    # Print final summary
    all_results.print_summary()
    
    return len(all_results.failed_tests) == 0

if __name__ == "__main__":
    success = main()
    exit(0 if success else 1)