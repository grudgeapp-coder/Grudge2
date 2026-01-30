#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App
E2E Test: League-Wide Practice Creation and Notifications
"""

import asyncio
import httpx
import json
from datetime import datetime, timedelta
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/frontend/.env')

# Get backend URL from frontend env
BACKEND_URL = os.getenv('EXPO_PUBLIC_BACKEND_URL', 'https://grudgematch-app.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class GrudgeAPITester:
    def __init__(self):
        self.client = httpx.AsyncClient(timeout=30.0)
        self.alice_token = None
        self.bob_token = None
        self.alice_user_id = None
        self.bob_user_id = None
        self.team_alpha_id = None
        self.team_beta_id = None
        self.league_id = None
        self.season_id = None
        self.match_id = None
        self.practice_id = None
        
    async def close(self):
        await self.client.aclose()
    
    async def register_user(self, email: str, password: str, name: str) -> dict:
        """Register a new user"""
        response = await self.client.post(f"{API_BASE}/auth/register", json={
            "email": email,
            "password": password,
            "name": name,
            "dupr_rating": 4.0
        })
        print(f"Register {name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ User {name} registered successfully")
            return data
        else:
            print(f"❌ Failed to register {name}: {response.text}")
            return None
    
    async def create_team(self, token: str, team_name: str) -> dict:
        """Create a new team"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/teams", 
            json={"name": team_name}, 
            headers=headers
        )
        print(f"Create team {team_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Team {team_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create team {team_name}: {response.text}")
            return None
    
    async def create_league(self, token: str, league_name: str, team_id: str) -> dict:
        """Create a new league"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues", 
            json={"name": league_name, "team_id": team_id}, 
            headers=headers
        )
        print(f"Create league {league_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ League {league_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create league {league_name}: {response.text}")
            return None
    
    async def join_league_request(self, token: str, invite_code: str, team_id: str) -> bool:
        """Request to join a league"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues/join-request", 
            json={"invite_code": invite_code, "team_id": team_id}, 
            headers=headers
        )
        print(f"League join request: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ League join request sent successfully")
            return True
        else:
            print(f"❌ Failed to send league join request: {response.text}")
            return False
    
    async def approve_league_join_request(self, token: str, league_id: str, request_id: str) -> bool:
        """Approve a league join request"""
        headers = {"Authorization": f"Bearer {token}"}
        
        # First get pending requests
        response = await self.client.get(f"{API_BASE}/leagues/{league_id}/join-requests", headers=headers)
        if response.status_code == 200:
            requests = response.json()
            if requests:
                request_id = requests[0]["request_id"]
                
                # Approve the request
                response = await self.client.post(
                    f"{API_BASE}/leagues/{league_id}/join-requests/{request_id}/respond",
                    json={"action": "approve"},
                    headers=headers
                )
                print(f"Approve league join request: {response.status_code}")
                if response.status_code == 200:
                    print(f"✅ League join request approved successfully")
                    return True
        
        print(f"❌ Failed to approve league join request")
        return False
    
    async def create_season(self, token: str, league_id: str, season_name: str) -> dict:
        """Create a new season"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/leagues/{league_id}/seasons", 
            json={
                "name": season_name,
                "rounds_robin": 1,
                "doubles_per_match": 3,
                "singles_per_match": 2,
                "points_to_win": 11,
                "sets_to_win": 1
            }, 
            headers=headers
        )
        print(f"Create season {season_name}: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Season {season_name} created successfully")
            return data
        else:
            print(f"❌ Failed to create season {season_name}: {response.text}")
            return None
    
    async def schedule_match(self, token: str, match_id: str) -> bool:
        """Schedule a match"""
        headers = {"Authorization": f"Bearer {token}"}
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        
        response = await self.client.put(f"{API_BASE}/matches/{match_id}/schedule", 
            json={
                "date": tomorrow,
                "time": "7:00 PM",
                "location": "Central Courts"
            }, 
            headers=headers
        )
        print(f"Schedule match: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ Match scheduled successfully")
            return True
        else:
            print(f"❌ Failed to schedule match: {response.text}")
            return False
    
    async def set_availability(self, token: str, match_id: str, status: str = "available") -> bool:
        """Set player availability for a match"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/matches/{match_id}/availability", 
            json={"status": status}, 
            headers=headers
        )
        print(f"Set availability to {status}: {response.status_code}")
        if response.status_code == 200:
            print(f"✅ Availability set to {status} successfully")
            return True
        else:
            print(f"❌ Failed to set availability: {response.text}")
            return False
    
    async def assign_player_to_match(self, token: str, match_id: str, user_id: str) -> dict:
        """Try to assign a player to a match - this is the security test"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/matches/{match_id}/assign", 
            json={"user_id": user_id}, 
            headers=headers
        )
        print(f"Assign player to match: {response.status_code}")
        return {
            "status_code": response.status_code,
            "response": response.text if response.status_code != 200 else response.json()
        }
    
    async def create_league_wide_practice(self, token: str, team_id: str, league_id: str) -> dict:
        """Create a league-wide practice"""
        headers = {"Authorization": f"Bearer {token}"}
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        
        response = await self.client.post(f"{API_BASE}/teams/{team_id}/practices", 
            json={
                "date": tomorrow,
                "time": "10:00 AM",
                "location": "Main Court",
                "is_league_wide": True,
                "league_id": league_id
            }, 
            headers=headers
        )
        print(f"Create league-wide practice: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ League-wide practice created successfully")
            return data
        else:
            print(f"❌ Failed to create league-wide practice: {response.text}")
            return None
    
    async def get_notifications(self, token: str) -> list:
        """Get user notifications"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.get(f"{API_BASE}/notifications", headers=headers)
        print(f"Get notifications: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Retrieved {len(data)} notifications")
            return data
        else:
            print(f"❌ Failed to get notifications: {response.text}")
            return []
    
    async def get_league_practices(self, token: str, league_id: str) -> list:
        """Get league-wide practices"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.get(f"{API_BASE}/leagues/{league_id}/practices", headers=headers)
        print(f"Get league practices: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Retrieved {len(data)} league practices")
            return data
        else:
            print(f"❌ Failed to get league practices: {response.text}")
            return []
    
    async def rsvp_to_practice(self, token: str, practice_id: str, status: str = "going") -> bool:
        """RSVP to a practice"""
        headers = {"Authorization": f"Bearer {token}"}
        response = await self.client.post(f"{API_BASE}/practices/{practice_id}/rsvp", 
            json={"status": status}, 
            headers=headers
        )
        print(f"RSVP to practice ({status}): {response.status_code}")
        if response.status_code == 200:
            print(f"✅ RSVP to practice successful")
            return True
        else:
            print(f"❌ Failed to RSVP to practice: {response.text}")
            return False
    
    async def get_practice_details(self, token: str, practice_id: str) -> dict:
        """Get practice details to verify RSVP"""
        headers = {"Authorization": f"Bearer {token}"}
        # We need to get practices through team endpoint since there's no direct practice endpoint
        # Let's try to get it through team practices
        response = await self.client.get(f"{API_BASE}/teams/{self.team_alpha_id}/practices", headers=headers)
        if response.status_code == 200:
            practices = response.json()
            for practice in practices:
                if practice.get("practice_id") == practice_id:
                    return practice
        return None

async def run_e2e_league_practice_test():
    """Run E2E test for League-Wide Practice Creation and Notifications"""
    tester = GrudgeAPITester()
    
    try:
        print("🚀 Starting E2E Test: League-Wide Practice Creation and Notifications")
        print("=" * 70)
        
        # Test 1: Setup - Create Users and Teams
        print("\n📝 TEST 1: Setup - Create Users and Teams")
        print("-" * 50)
        
        # Register User A (alice_e2e@test.com)
        alice_data = await tester.register_user("alice_e2e@test.com", "SecurePass123!", "Alice Captain")
        if not alice_data:
            print("❌ CRITICAL: Alice registration failed")
            return False
        tester.alice_token = alice_data["session_token"]
        tester.alice_user_id = alice_data["user_id"]
        
        # Register User B (bob_e2e@test.com)
        bob_data = await tester.register_user("bob_e2e@test.com", "SecurePass123!", "Bob Player")
        if not bob_data:
            print("❌ CRITICAL: Bob registration failed")
            return False
        tester.bob_token = bob_data["session_token"]
        tester.bob_user_id = bob_data["user_id"]
        
        # User A creates Team Alpha
        team_alpha = await tester.create_team(tester.alice_token, "Team Alpha")
        if not team_alpha:
            print("❌ CRITICAL: Team Alpha creation failed")
            return False
        tester.team_alpha_id = team_alpha["team_id"]
        
        # User B creates Team Beta
        team_beta = await tester.create_team(tester.bob_token, "Team Beta")
        if not team_beta:
            print("❌ CRITICAL: Team Beta creation failed")
            return False
        tester.team_beta_id = team_beta["team_id"]
        
        print("✅ SETUP COMPLETE: Users and teams created successfully")
        
        # Test 2: Setup - Create League with Two Teams
        print("\n🏅 TEST 2: Setup - Create League with Two Teams")
        print("-" * 50)
        
        # User A creates a league called "E2E Test League" with Team Alpha
        league = await tester.create_league(tester.alice_token, "E2E Test League", tester.team_alpha_id)
        if not league:
            print("❌ CRITICAL: League creation failed")
            return False
        tester.league_id = league["league_id"]
        league_invite_code = league["invite_code"]
        
        print(f"✅ League created with invite code: {league_invite_code}")
        
        # User B uses the invite code to request joining Team Beta to the league
        join_success = await tester.join_league_request(tester.bob_token, league_invite_code, tester.team_beta_id)
        if not join_success:
            print("❌ CRITICAL: League join request failed")
            return False
        
        # User A (league manager) approves Team Beta's join request
        approve_success = await tester.approve_league_join_request(tester.alice_token, tester.league_id, "dummy")
        if not approve_success:
            print("❌ CRITICAL: League join approval failed")
            return False
        
        print("✅ LEAGUE SETUP COMPLETE: Both teams are now in the league")
        
        # Test 3: Create League-Wide Practice
        print("\n🏓 TEST 3: Create League-Wide Practice")
        print("-" * 50)
        
        # User A creates a league-wide practice
        practice = await tester.create_league_wide_practice(tester.alice_token, tester.team_alpha_id, tester.league_id)
        if not practice:
            print("❌ CRITICAL: League-wide practice creation failed")
            return False
        tester.practice_id = practice["practice_id"]
        
        # Verify practice has correct league-wide flags
        if not practice.get("is_league_wide") or practice.get("league_id") != tester.league_id:
            print(f"❌ PRACTICE DATA ERROR: is_league_wide={practice.get('is_league_wide')}, league_id={practice.get('league_id')}")
            return False
        
        print("✅ LEAGUE-WIDE PRACTICE CREATED: Practice created with correct league-wide flags")
        
        # Test 4: Verify Notifications
        print("\n🔔 TEST 4: Verify Notifications")
        print("-" * 50)
        
        # Wait a moment for notifications to be processed
        await asyncio.sleep(2)
        
        # GET /api/notifications for User B
        bob_notifications = await tester.get_notifications(tester.bob_token)
        
        # Verify User B received a notification about the league-wide practice
        league_practice_notification = None
        for notif in bob_notifications:
            if (notif.get("type") == "practice" and 
                notif.get("data", {}).get("is_league_wide") == True and
                notif.get("data", {}).get("practice_id") == tester.practice_id):
                league_practice_notification = notif
                break
        
        if not league_practice_notification:
            print(f"❌ NOTIFICATION TEST FAILED: No league-wide practice notification found")
            print(f"   Bob has {len(bob_notifications)} notifications:")
            for i, notif in enumerate(bob_notifications):
                print(f"   {i+1}. Type: {notif.get('type')}, Data: {notif.get('data')}")
            return False
        
        # Verify notification contains is_league_wide: true in the data field
        notif_data = league_practice_notification.get("data", {})
        if notif_data.get("is_league_wide") != True:
            print(f"❌ NOTIFICATION DATA ERROR: is_league_wide should be True, got {notif_data.get('is_league_wide')}")
            return False
        
        print("✅ NOTIFICATION VERIFIED: User B received league-wide practice notification with is_league_wide: true")
        print(f"   Title: {league_practice_notification.get('title')}")
        print(f"   Body: {league_practice_notification.get('body')}")
        print(f"   Data: {notif_data}")
        
        # Test 5: Test RSVP from Different Team
        print("\n✅ TEST 5: Test RSVP from Different Team")
        print("-" * 50)
        
        # User B RSVPs to the league-wide practice as "going"
        rsvp_success = await tester.rsvp_to_practice(tester.bob_token, tester.practice_id, "going")
        if not rsvp_success:
            print("❌ RSVP TEST FAILED: Bob could not RSVP to league-wide practice")
            return False
        
        # Verify RSVP includes team_id and team_name for Team Beta
        league_practices = await tester.get_league_practices(tester.bob_token, tester.league_id)
        target_practice = None
        for practice in league_practices:
            if practice.get("practice_id") == tester.practice_id:
                target_practice = practice
                break
        
        if not target_practice:
            print("❌ RSVP VERIFICATION FAILED: Could not find practice in league practices")
            return False
        
        # Find Bob's RSVP in attendees
        bob_attendee = None
        for attendee in target_practice.get("attendees", []):
            if attendee.get("user_id") == tester.bob_user_id and attendee.get("status") == "going":
                bob_attendee = attendee
                break
        
        if not bob_attendee:
            print("❌ RSVP VERIFICATION FAILED: Bob's RSVP not found in attendees")
            return False
        
        # Verify RSVP includes team_id and team_name
        if not bob_attendee.get("team_id") or not bob_attendee.get("team_name"):
            print(f"❌ RSVP DATA ERROR: Missing team info - team_id: {bob_attendee.get('team_id')}, team_name: {bob_attendee.get('team_name')}")
            return False
        
        if bob_attendee.get("team_id") != tester.team_beta_id or bob_attendee.get("team_name") != "Team Beta":
            print(f"❌ RSVP DATA ERROR: Wrong team info - expected Team Beta ({tester.team_beta_id}), got {bob_attendee.get('team_name')} ({bob_attendee.get('team_id')})")
            return False
        
        print("✅ RSVP VERIFIED: User B's RSVP includes correct team_id and team_name for Team Beta")
        print(f"   User: {bob_attendee.get('name')}")
        print(f"   Status: {bob_attendee.get('status')}")
        print(f"   Team ID: {bob_attendee.get('team_id')}")
        print(f"   Team Name: {bob_attendee.get('team_name')}")
        
        # Test 6: Test League Join Requests Endpoint
        print("\n📋 TEST 6: Test League Join Requests Endpoint")
        print("-" * 50)
        
        # GET /api/leagues/{league_id}/join-requests
        headers = {"Authorization": f"Bearer {tester.alice_token}"}
        response = await tester.client.get(f"{API_BASE}/leagues/{tester.league_id}/join-requests", headers=headers)
        
        if response.status_code != 200:
            print(f"❌ JOIN REQUESTS ENDPOINT FAILED: Status {response.status_code}, Response: {response.text}")
            return False
        
        join_requests = response.json()
        if not isinstance(join_requests, list):
            print(f"❌ JOIN REQUESTS ENDPOINT ERROR: Response is not a list, got {type(join_requests)}")
            return False
        
        # Verify endpoint returns correctly (empty list since all approved)
        if len(join_requests) != 0:
            print(f"❌ JOIN REQUESTS ENDPOINT ERROR: Expected empty list, got {len(join_requests)} requests")
            return False
        
        print("✅ JOIN REQUESTS ENDPOINT VERIFIED: Returns empty list correctly (all requests processed)")
        
        print("\n" + "=" * 70)
        print("🎉 ALL E2E TESTS PASSED!")
        print("League-wide practice creation and notifications working correctly.")
        print("=" * 70)
        
        return True
        
    except Exception as e:
        print(f"❌ CRITICAL ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
        return False
    
    finally:
        await tester.close()

if __name__ == "__main__":
    success = asyncio.run(run_e2e_league_practice_test())
    exit(0 if success else 1)