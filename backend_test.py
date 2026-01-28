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

def main():
    """Run all join request workflow tests"""
    print("🚀 STARTING TEAM AND LEAGUE JOIN REQUEST WORKFLOW TESTS")
    print("="*60)
    print(f"Backend URL: {BACKEND_URL}")
    print("="*60)
    
    all_results = TestResults()
    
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