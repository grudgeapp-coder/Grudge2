#!/usr/bin/env python3
"""
Backend API Testing for NEW endpoints as requested in review_request
Testing specific new endpoints:
1. GET /api/teams/{team_id}/roster - Returns roster for teams in the same league
2. GET /api/leagues/{league_id}/managers - Returns league manager names  
3. POST /api/leagues - Create league now accepts team_id in request body
4. PUT /api/auth/profile - Profile updates should propagate to team memberships
"""

import requests
import json
import time
from datetime import datetime

# Get backend URL from frontend .env
BACKEND_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

class TestResults:
    def __init__(self):
        self.results = []
        
    def add_result(self, test_name, success, message, details=None):
        self.results.append({
            "test": test_name,
            "success": success,
            "message": message,
            "details": details or {},
            "timestamp": datetime.now().isoformat()
        })
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details:
            print(f"   Details: {details}")
    
    def get_summary(self):
        passed = sum(1 for r in self.results if r["success"])
        total = len(self.results)
        return f"Tests: {passed}/{total} passed"

def make_request(method, endpoint, headers=None, json_data=None, expected_status=200):
    """Make HTTP request with error handling"""
    url = f"{BACKEND_URL}{endpoint}"
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=headers)
        elif method.upper() == "POST":
            response = requests.post(url, headers=headers, json=json_data)
        elif method.upper() == "PUT":
            response = requests.put(url, headers=headers, json=json_data)
        elif method.upper() == "DELETE":
            response = requests.delete(url, headers=headers, json=json_data)
        else:
            raise ValueError(f"Unsupported method: {method}")
        
        return {
            "success": response.status_code == expected_status,
            "status_code": response.status_code,
            "data": response.json() if response.content else {},
            "response": response
        }
    except Exception as e:
        return {
            "success": False,
            "status_code": 0,
            "data": {},
            "error": str(e)
        }

def register_user(email, password, name):
    """Register a new user and return auth token"""
    result = make_request("POST", "/auth/register", json_data={
        "email": email,
        "password": password,
        "name": name
    })
    
    if result["success"]:
        return {
            "success": True,
            "token": result["data"]["session_token"],
            "user_id": result["data"]["user_id"],
            "user_data": result["data"]
        }
    else:
        return {
            "success": False,
            "error": result.get("error", f"Status: {result['status_code']}")
        }

def create_team(token, team_name):
    """Create a team and return team data"""
    headers = {"Authorization": f"Bearer {token}"}
    result = make_request("POST", "/teams", headers=headers, json_data={
        "name": team_name
    })
    
    if result["success"]:
        return {
            "success": True,
            "team_data": result["data"]
        }
    else:
        return {
            "success": False,
            "error": result.get("error", f"Status: {result['status_code']}")
        }

def create_league(token, league_name, team_id=None):
    """Create a league and return league data"""
    headers = {"Authorization": f"Bearer {token}"}
    payload = {"name": league_name}
    if team_id:
        payload["team_id"] = team_id
    
    result = make_request("POST", "/leagues", headers=headers, json_data=payload)
    
    if result["success"]:
        return {
            "success": True,
            "league_data": result["data"]
        }
    else:
        return {
            "success": False,
            "error": result.get("error", f"Status: {result['status_code']}")
        }

def join_league(token, invite_code, team_id):
    """Request to join a league"""
    headers = {"Authorization": f"Bearer {token}"}
    result = make_request("POST", "/leagues/join-request", headers=headers, json_data={
        "invite_code": invite_code,
        "team_id": team_id
    })
    
    return result

def approve_league_join_request(token, league_id, request_id):
    """Approve a league join request"""
    headers = {"Authorization": f"Bearer {token}"}
    result = make_request("POST", f"/leagues/{league_id}/join-requests/{request_id}/respond", 
                         headers=headers, json_data={"action": "approve"})
    return result

def test_new_endpoints():
    """Test the new backend endpoints as specified in review request"""
    test_results = TestResults()
    
    print("🚀 Starting Backend API Tests for NEW Endpoints")
    print("=" * 60)
    
    # Test data
    timestamp = int(time.time())
    user1_email = f"testuser1_{timestamp}@example.com"
    user2_email = f"testuser2_{timestamp}@example.com"
    user3_email = f"testuser3_{timestamp}@example.com"
    password = "TestPassword123!"
    
    # Step 1: Register users
    print("\n📝 Step 1: Registering test users...")
    
    user1_result = register_user(user1_email, password, "Alice Johnson")
    if not user1_result["success"]:
        test_results.add_result("User 1 Registration", False, f"Failed to register user1: {user1_result['error']}")
        return test_results
    
    user2_result = register_user(user2_email, password, "Bob Smith")
    if not user2_result["success"]:
        test_results.add_result("User 2 Registration", False, f"Failed to register user2: {user2_result['error']}")
        return test_results
    
    user3_result = register_user(user3_email, password, "Charlie Brown")
    if not user3_result["success"]:
        test_results.add_result("User 3 Registration", False, f"Failed to register user3: {user3_result['error']}")
        return test_results
    
    test_results.add_result("User Registration", True, "All 3 users registered successfully")
    
    # Extract tokens and user IDs
    user1_token = user1_result["token"]
    user1_id = user1_result["user_id"]
    user2_token = user2_result["token"]
    user2_id = user2_result["user_id"]
    user3_token = user3_result["token"]
    user3_id = user3_result["user_id"]
    
    # Step 2: Create teams
    print("\n🏆 Step 2: Creating teams...")
    
    team1_result = create_team(user1_token, f"Thunder Bolts {timestamp}")
    if not team1_result["success"]:
        test_results.add_result("Team 1 Creation", False, f"Failed to create team1: {team1_result['error']}")
        return test_results
    
    team2_result = create_team(user2_token, f"Lightning Strikes {timestamp}")
    if not team2_result["success"]:
        test_results.add_result("Team 2 Creation", False, f"Failed to create team2: {team2_result['error']}")
        return test_results
    
    team3_result = create_team(user3_token, f"Storm Chasers {timestamp}")
    if not team3_result["success"]:
        test_results.add_result("Team 3 Creation", False, f"Failed to create team3: {team3_result['error']}")
        return test_results
    
    test_results.add_result("Team Creation", True, "All 3 teams created successfully")
    
    # Extract team data
    team1_data = team1_result["team_data"]
    team2_data = team2_result["team_data"]
    team3_data = team3_result["team_data"]
    
    team1_id = team1_data["team_id"]
    team2_id = team2_data["team_id"]
    team3_id = team3_data["team_id"]
    
    # Step 3: Test POST /api/leagues with team_id
    print("\n🏟️ Step 3: Testing POST /api/leagues with team_id...")
    
    league_result = create_league(user1_token, f"Elite League {timestamp}", team1_id)
    if not league_result["success"]:
        test_results.add_result("POST /api/leagues with team_id", False, 
                               f"Failed to create league with team_id: {league_result['error']}")
        return test_results
    
    league_data = league_result["league_data"]
    league_id = league_data["league_id"]
    invite_code = league_data["invite_code"]
    
    # Verify the league was created for the specified team
    if league_data.get("teams") and len(league_data["teams"]) > 0:
        if league_data["teams"][0]["team_id"] == team1_id:
            test_results.add_result("POST /api/leagues with team_id", True, 
                                   "League created successfully with specified team_id")
        else:
            test_results.add_result("POST /api/leagues with team_id", False, 
                                   "League created but wrong team_id in teams array")
    else:
        test_results.add_result("POST /api/leagues with team_id", False, 
                               "League created but no teams array found")
    
    # Step 4: Test GET /api/leagues/{league_id}/managers
    print("\n👥 Step 4: Testing GET /api/leagues/{league_id}/managers...")
    
    headers = {"Authorization": f"Bearer {user1_token}"}
    managers_result = make_request("GET", f"/leagues/{league_id}/managers", headers=headers)
    
    if managers_result["success"]:
        managers_data = managers_result["data"]
        if isinstance(managers_data, list) and len(managers_data) > 0:
            # Check if the response contains user_id and name
            manager = managers_data[0]
            if "user_id" in manager and "name" in manager:
                if manager["user_id"] == user1_id and manager["name"] == "Alice Johnson":
                    test_results.add_result("GET /api/leagues/{league_id}/managers", True, 
                                           "Manager names returned correctly with user_id and name")
                else:
                    test_results.add_result("GET /api/leagues/{league_id}/managers", False, 
                                           f"Manager data incorrect: {manager}")
            else:
                test_results.add_result("GET /api/leagues/{league_id}/managers", False, 
                                       "Manager response missing user_id or name fields")
        else:
            test_results.add_result("GET /api/leagues/{league_id}/managers", False, 
                                   "No managers returned or invalid response format")
    else:
        test_results.add_result("GET /api/leagues/{league_id}/managers", False, 
                               f"Failed to get managers: Status {managers_result['status_code']}")
    
    # Step 5: Add team2 to the same league
    print("\n🤝 Step 5: Adding second team to league...")
    
    # Team2 requests to join league
    join_result = join_league(user2_token, invite_code, team2_id)
    if not join_result["success"]:
        test_results.add_result("Team 2 League Join Request", False, 
                               f"Failed to request league join: Status {join_result['status_code']}")
        return test_results
    
    # Get join requests
    headers = {"Authorization": f"Bearer {user1_token}"}
    requests_result = make_request("GET", f"/leagues/{league_id}/join-requests", headers=headers)
    
    if not requests_result["success"] or not requests_result["data"]:
        test_results.add_result("Get League Join Requests", False, 
                               "Failed to get join requests or no requests found")
        return test_results
    
    request_id = requests_result["data"][0]["request_id"]
    
    # Approve the join request
    approve_result = approve_league_join_request(user1_token, league_id, request_id)
    if not approve_result["success"]:
        test_results.add_result("Approve League Join Request", False, 
                               f"Failed to approve join request: Status {approve_result['status_code']}")
        return test_results
    
    test_results.add_result("Team League Join Process", True, "Team2 successfully joined league")
    
    # Step 6: Test GET /api/teams/{team_id}/roster - Same League Access
    print("\n👀 Step 6: Testing GET /api/teams/{team_id}/roster for same league access...")
    
    # User1 should be able to view User2's team roster (same league)
    headers = {"Authorization": f"Bearer {user1_token}"}
    roster_result = make_request("GET", f"/teams/{team2_id}/roster", headers=headers)
    
    if roster_result["success"]:
        roster_data = roster_result["data"]
        if "team_id" in roster_data and "name" in roster_data and "members" in roster_data:
            if roster_data["team_id"] == team2_id and isinstance(roster_data["members"], list):
                test_results.add_result("GET /api/teams/{team_id}/roster - Same League", True, 
                                       "Successfully retrieved roster for team in same league")
            else:
                test_results.add_result("GET /api/teams/{team_id}/roster - Same League", False, 
                                       "Roster data format incorrect")
        else:
            test_results.add_result("GET /api/teams/{team_id}/roster - Same League", False, 
                                   "Missing required fields in roster response")
    else:
        test_results.add_result("GET /api/teams/{team_id}/roster - Same League", False, 
                               f"Failed to get roster: Status {roster_result['status_code']}")
    
    # Step 7: Test GET /api/teams/{team_id}/roster - Different League Access (403 Expected)
    print("\n🚫 Step 7: Testing GET /api/teams/{team_id}/roster for different league access...")
    
    # User3 (not in league) should NOT be able to view User2's team roster
    headers = {"Authorization": f"Bearer {user3_token}"}
    roster_result = make_request("GET", f"/teams/{team2_id}/roster", headers=headers, expected_status=403)
    
    if roster_result["success"]:  # Expected 403, so success means we got 403
        test_results.add_result("GET /api/teams/{team_id}/roster - Different League", True, 
                               "Correctly returned 403 for user not in same league")
    else:
        if roster_result["status_code"] == 403:
            test_results.add_result("GET /api/teams/{team_id}/roster - Different League", True, 
                                   "Correctly returned 403 for user not in same league")
        else:
            test_results.add_result("GET /api/teams/{team_id}/roster - Different League", False, 
                                   f"Expected 403 but got {roster_result['status_code']}")
    
    # Step 8: Test PUT /api/auth/profile - Profile Update Propagation
    print("\n👤 Step 8: Testing PUT /api/auth/profile propagation to team memberships...")
    
    # Update user1's profile
    headers = {"Authorization": f"Bearer {user1_token}"}
    new_name = "Alice Johnson-Updated"
    new_picture = "https://example.com/new-profile-pic.jpg"
    
    profile_result = make_request("PUT", "/auth/profile", headers=headers, json_data={
        "name": new_name,
        "picture": new_picture
    })
    
    if not profile_result["success"]:
        test_results.add_result("PUT /api/auth/profile", False, 
                               f"Failed to update profile: Status {profile_result['status_code']}")
        return test_results
    
    # Verify the profile was updated
    profile_data = profile_result["data"]
    if profile_data.get("name") == new_name and profile_data.get("picture") == new_picture:
        test_results.add_result("PUT /api/auth/profile - Profile Update", True, 
                               "Profile updated successfully")
    else:
        test_results.add_result("PUT /api/auth/profile - Profile Update", False, 
                               "Profile update response incorrect")
        return test_results
    
    # Verify propagation to team membership
    # Get team1 data to check if member info was updated
    team_result = make_request("GET", f"/teams/{team1_id}", headers=headers)
    
    if team_result["success"]:
        team_data = team_result["data"]
        members = team_data.get("members", [])
        user1_member = next((m for m in members if m["user_id"] == user1_id), None)
        
        if user1_member:
            if user1_member.get("name") == new_name and user1_member.get("picture") == new_picture:
                test_results.add_result("PUT /api/auth/profile - Team Propagation", True, 
                                       "Profile changes propagated to team membership correctly")
            else:
                test_results.add_result("PUT /api/auth/profile - Team Propagation", False, 
                                       f"Team member data not updated: {user1_member}")
        else:
            test_results.add_result("PUT /api/auth/profile - Team Propagation", False, 
                                   "User not found in team members")
    else:
        test_results.add_result("PUT /api/auth/profile - Team Propagation", False, 
                               f"Failed to get team data: Status {team_result['status_code']}")
    
    print("\n" + "=" * 60)
    print(f"🏁 Testing Complete: {test_results.get_summary()}")
    
    return test_results

if __name__ == "__main__":
    results = test_new_endpoints()
    
    # Print detailed results
    print("\n📊 DETAILED TEST RESULTS:")
    print("=" * 60)
    
    for result in results.results:
        status = "✅ PASS" if result["success"] else "❌ FAIL"
        print(f"{status} {result['test']}")
        print(f"   Message: {result['message']}")
        if result["details"]:
            print(f"   Details: {result['details']}")
        print()
    
    # Summary
    passed = sum(1 for r in results.results if r["success"])
    total = len(results.results)
    success_rate = (passed / total * 100) if total > 0 else 0
    
    print(f"📈 FINAL SUMMARY:")
    print(f"   Tests Passed: {passed}/{total} ({success_rate:.1f}%)")
    
    if passed == total:
        print("🎉 ALL TESTS PASSED!")
    else:
        print("⚠️  Some tests failed - see details above")