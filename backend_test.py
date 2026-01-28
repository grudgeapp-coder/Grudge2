#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App - Match Management Features
Testing the NEW match management features:
1. Match Reschedule Endpoint
2. Match Scheduled Notifications  
3. Pending Availability Endpoint
"""

import requests
import json
import time
from datetime import datetime, timedelta

# Configuration
BASE_URL = "https://picklesquad.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.errors = []
    
    def success(self, test_name):
        print(f"✅ {test_name}")
        self.passed += 1
    
    def failure(self, test_name, error):
        print(f"❌ {test_name}: {error}")
        self.failed += 1
        self.errors.append(f"{test_name}: {error}")
    
    def summary(self):
        total = self.passed + self.failed
        print(f"\n📊 Test Summary: {self.passed}/{total} passed")
        if self.errors:
            print("\n🔍 Failures:")
            for error in self.errors:
                print(f"  - {error}")

def make_request(method, endpoint, data=None, headers=None, token=None):
    """Make HTTP request with proper error handling"""
    url = f"{BASE_URL}{endpoint}"
    req_headers = HEADERS.copy()
    if headers:
        req_headers.update(headers)
    if token:
        req_headers["Authorization"] = f"Bearer {token}"
    
    try:
        if method == "GET":
            response = requests.get(url, headers=req_headers, timeout=30)
        elif method == "POST":
            response = requests.post(url, json=data, headers=req_headers, timeout=30)
        elif method == "PUT":
            response = requests.put(url, json=data, headers=req_headers, timeout=30)
        elif method == "DELETE":
            response = requests.delete(url, headers=req_headers, timeout=30)
        
        return response
    except requests.exceptions.Timeout:
        print(f"Request timeout for {method} {url}")
        return None
    except requests.exceptions.ConnectionError:
        print(f"Connection error for {method} {url}")
        return None
    except requests.exceptions.RequestException as e:
        print(f"Request failed for {method} {url}: {e}")
        return None

def test_match_management_features():
    """Test the new match management features"""
    results = TestResults()
    
    print("🚀 Starting Match Management Features Testing...")
    print("=" * 60)
    
    # Test data
    users = []
    teams = []
    league_data = None
    season_data = None
    match_data = None
    
    try:
        # Step 1: Create two users
        print("\n📝 Step 1: Creating test users...")
        
        user1_data = {
            "email": f"alice.captain.{int(time.time())}@test.com",
            "password": "password123",
            "name": "Alice Captain",
            "dupr_rating": 4.5
        }
        
        user2_data = {
            "email": f"bob.player.{int(time.time())}@test.com", 
            "password": "password123",
            "name": "Bob Player",
            "dupr_rating": 4.0
        }
        
        # Register users
        for i, user_data in enumerate([user1_data, user2_data], 1):
            response = make_request("POST", "/auth/register", user_data)
            if response and response.status_code == 200:
                user_info = response.json()
                users.append({
                    "user_id": user_info["user_id"],
                    "token": user_info["session_token"],
                    "name": user_info["name"],
                    "email": user_data["email"]
                })
                results.success(f"User {i} registration ({user_info['name']})")
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure(f"User {i} registration", error_msg)
                return results
        
        # Step 2: Create two teams
        print("\n🏆 Step 2: Creating teams...")
        
        team_names = ["Team Alpha", "Team Beta"]
        for i, (user, team_name) in enumerate(zip(users, team_names)):
            team_data = {"name": team_name}
            response = make_request("POST", "/teams", team_data, token=user["token"])
            if response and response.status_code == 200:
                team_info = response.json()
                teams.append({
                    "team_id": team_info["team_id"],
                    "name": team_info["name"],
                    "owner": user,
                    "invite_code": team_info["invite_code"]
                })
                results.success(f"Team creation ({team_name})")
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure(f"Team creation ({team_name})", error_msg)
                return results
        
        # Step 3: Create league with first team
        print("\n🏅 Step 3: Creating league...")
        
        league_create_data = {
            "name": "Elite Pickleball League",
            "team_id": teams[0]["team_id"]
        }
        response = make_request("POST", "/leagues", league_create_data, token=users[0]["token"])
        if response and response.status_code == 200:
            league_data = response.json()
            results.success(f"League creation ({league_data['name']})")
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("League creation", error_msg)
            return results
        
        # Step 4: Second team joins league
        print("\n🤝 Step 4: Second team joining league...")
        
        join_request_data = {
            "invite_code": league_data["invite_code"],
            "team_id": teams[1]["team_id"]
        }
        response = make_request("POST", "/leagues/join-request", join_request_data, token=users[1]["token"])
        if response and response.status_code == 200:
            results.success("League join request sent")
            
            # Approve the join request
            time.sleep(1)  # Brief delay
            
            # Get pending requests
            response = make_request("GET", f"/leagues/{league_data['league_id']}/join-requests", token=users[0]["token"])
            if response and response.status_code == 200:
                requests_list = response.json()
                if requests_list:
                    request_id = requests_list[0]["request_id"]
                    
                    # Approve the request
                    approve_data = {"action": "approve"}
                    response = make_request("POST", f"/leagues/{league_data['league_id']}/join-requests/{request_id}/respond", 
                                          approve_data, token=users[0]["token"])
                    if response and response.status_code == 200:
                        results.success("League join request approved")
                    else:
                        error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                        results.failure("League join request approval", error_msg)
                        return results
                else:
                    results.failure("League join request approval", "No pending requests found")
                    return results
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure("Get league join requests", error_msg)
                return results
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("League join request", error_msg)
            return results
        
        # Step 5: Create season (requires 2+ teams)
        print("\n📅 Step 5: Creating season...")
        
        season_create_data = {
            "name": "Spring 2025 Season",
            "rounds_robin": 1,
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 2
        }
        response = make_request("POST", f"/leagues/{league_data['league_id']}/seasons", 
                              season_create_data, token=users[0]["token"])
        if response and response.status_code == 200:
            season_data = response.json()
            results.success(f"Season creation ({season_data['name']})")
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("Season creation", error_msg)
            return results
        
        # Step 6: Get matches from season
        print("\n⚽ Step 6: Getting matches...")
        
        response = make_request("GET", f"/seasons/{season_data['season_id']}/matches", 
                              token=users[0]["token"])
        if response and response.status_code == 200:
            matches = response.json()
            if matches:
                match_data = matches[0]  # Use first match
                results.success(f"Retrieved matches (found {len(matches)} matches)")
            else:
                results.failure("Get matches", "No matches found in season")
                return results
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("Get matches", error_msg)
            return results
        
        # Step 7: Schedule the match (should trigger notifications)
        print("\n📋 Step 7: Testing Match Scheduling with Notifications...")
        
        future_date = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        schedule_data = {
            "date": future_date,
            "time": "7:00 PM",
            "location": "Central Park Courts"
        }
        
        response = make_request("PUT", f"/matches/{match_data['match_id']}/schedule", 
                              schedule_data, token=users[0]["token"])
        if response and response.status_code == 200:
            results.success("Match scheduling")
            
            # Verify notifications were sent to both team members
            time.sleep(2)  # Allow time for notifications to be created
            
            for i, user in enumerate(users):
                response = make_request("GET", "/notifications", token=user["token"])
                if response and response.status_code == 200:
                    notifications = response.json()
                    match_notifications = [n for n in notifications if n.get("type") == "match_assignment" 
                                         and "Match Scheduled" in n.get("title", "")]
                    if match_notifications:
                        results.success(f"Match scheduled notification received by {user['name']}")
                    else:
                        results.failure(f"Match scheduled notification for {user['name']}", "No match scheduled notification found")
                else:
                    error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                    results.failure(f"Get notifications for {user['name']}", error_msg)
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("Match scheduling", error_msg)
            return results
        
        # Step 8: Test Pending Availability Endpoint
        print("\n⏳ Step 8: Testing Pending Availability Endpoint...")
        
        # Both users should see this match in pending availability since they haven't set availability yet
        for i, user in enumerate(users):
            print(f"  Testing pending availability for {user['name']}...")
            response = make_request("GET", "/matches/pending-availability", token=user["token"])
            if response and response.status_code == 200:
                pending_matches = response.json()
                match_found = any(m["match_id"] == match_data["match_id"] for m in pending_matches)
                if match_found:
                    results.success(f"Pending availability endpoint - {user['name']} sees pending match")
                else:
                    results.failure(f"Pending availability for {user['name']}", "Match not found in pending availability")
            elif response:
                error_msg = response.json().get("detail", f"HTTP {response.status_code}") if response else "No response"
                results.failure(f"Pending availability for {user['name']}", error_msg)
            else:
                results.failure(f"Pending availability for {user['name']}", "No response")
        
        # Step 9: Set availability for one user
        print("\n✋ Step 9: Setting availability for one user...")
        
        availability_data = {"status": "available"}
        response = make_request("POST", f"/matches/{match_data['match_id']}/availability", 
                              availability_data, token=users[0]["token"])
        if response and response.status_code == 200:
            results.success(f"Set availability for {users[0]['name']}")
            
            # Verify pending availability excludes this match for user who set availability
            time.sleep(1)
            response = make_request("GET", "/matches/pending-availability", token=users[0]["token"])
            if response and response.status_code == 200:
                pending_matches = response.json()
                match_found = any(m["match_id"] == match_data["match_id"] for m in pending_matches)
                if not match_found:
                    results.success(f"Pending availability correctly excludes match for {users[0]['name']} after setting availability")
                else:
                    results.failure(f"Pending availability for {users[0]['name']}", "Match still appears in pending after setting availability")
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure(f"Pending availability check for {users[0]['name']}", error_msg)
            
            # Verify other user still sees it in pending
            response = make_request("GET", "/matches/pending-availability", token=users[1]["token"])
            if response and response.status_code == 200:
                pending_matches = response.json()
                match_found = any(m["match_id"] == match_data["match_id"] for m in pending_matches)
                if match_found:
                    results.success(f"Pending availability correctly shows match for {users[1]['name']} who hasn't set availability")
                else:
                    results.failure(f"Pending availability for {users[1]['name']}", "Match not found in pending for user who hasn't set availability")
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure(f"Pending availability check for {users[1]['name']}", error_msg)
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure(f"Set availability for {users[0]['name']}", error_msg)
        
        # Step 10: Test Match Reschedule Endpoint
        print("\n🔄 Step 10: Testing Match Reschedule Endpoint...")
        
        new_date = (datetime.now() + timedelta(days=14)).strftime("%Y-%m-%d")
        reschedule_data = {
            "date": new_date,
            "time": "7:00 PM", 
            "reason": "Weather conditions"
        }
        
        response = make_request("POST", f"/matches/{match_data['match_id']}/reschedule", 
                              reschedule_data, token=users[0]["token"])
        if response and response.status_code == 200:
            results.success("Match reschedule endpoint")
            
            # Verify match was updated and availabilities/assignments were reset
            time.sleep(1)
            response = make_request("GET", f"/seasons/{season_data['season_id']}/matches", 
                                  token=users[0]["token"])
            if response and response.status_code == 200:
                updated_matches = response.json()
                updated_match = next((m for m in updated_matches if m["match_id"] == match_data["match_id"]), None)
                if updated_match:
                    # Check if availabilities and assignments were reset
                    home_avail_reset = len(updated_match.get("home_availability", [])) == 0
                    away_avail_reset = len(updated_match.get("away_availability", [])) == 0
                    home_assign_reset = len(updated_match.get("home_assignments", [])) == 0
                    away_assign_reset = len(updated_match.get("away_assignments", [])) == 0
                    date_updated = updated_match.get("date") == new_date
                    rescheduled_flag = updated_match.get("rescheduled") == True
                    
                    if all([home_avail_reset, away_avail_reset, home_assign_reset, away_assign_reset, date_updated, rescheduled_flag]):
                        results.success("Match reschedule - availabilities and assignments reset correctly")
                    else:
                        results.failure("Match reschedule verification", f"Reset check failed - home_avail: {home_avail_reset}, away_avail: {away_avail_reset}, home_assign: {home_assign_reset}, away_assign: {away_assign_reset}, date: {date_updated}, rescheduled: {rescheduled_flag}")
                else:
                    results.failure("Match reschedule verification", "Updated match not found")
            else:
                error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                results.failure("Match reschedule verification", error_msg)
            
            # Verify reschedule notifications were sent to all team members
            time.sleep(2)  # Allow time for notifications
            
            for i, user in enumerate(users):
                response = make_request("GET", "/notifications", token=user["token"])
                if response and response.status_code == 200:
                    notifications = response.json()
                    reschedule_notifications = [n for n in notifications if n.get("type") == "match_assignment" 
                                              and "Match Rescheduled" in n.get("title", "")]
                    if reschedule_notifications:
                        results.success(f"Match reschedule notification received by {user['name']}")
                    else:
                        results.failure(f"Match reschedule notification for {user['name']}", "No match reschedule notification found")
                else:
                    error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                    results.failure(f"Get reschedule notifications for {user['name']}", error_msg)
            
            # Verify both users now see the match in pending availability again (since availabilities were reset)
            for i, user in enumerate(users):
                response = make_request("GET", "/matches/pending-availability", token=user["token"])
                if response and response.status_code == 200:
                    pending_matches = response.json()
                    match_found = any(m["match_id"] == match_data["match_id"] for m in pending_matches)
                    if match_found:
                        results.success(f"Pending availability after reschedule - {user['name']} sees match again")
                    else:
                        results.failure(f"Pending availability after reschedule for {user['name']}", "Match not found in pending after reschedule")
                else:
                    error_msg = response.json().get("detail", "Unknown error") if response else "No response"
                    results.failure(f"Pending availability after reschedule for {user['name']}", error_msg)
        else:
            error_msg = response.json().get("detail", "Unknown error") if response else "No response"
            results.failure("Match reschedule endpoint", error_msg)
    
    except Exception as e:
        results.failure("Test execution", f"Unexpected error: {str(e)}")
    
    return results

if __name__ == "__main__":
    print("🏓 Grudge Pickleball App - Match Management Features Backend Testing")
    print("=" * 70)
    
    results = test_match_management_features()
    results.summary()
    
    if results.failed > 0:
        exit(1)
    else:
        print("\n🎉 All tests passed! Match management features are working correctly.")
        exit(0)