#!/usr/bin/env python3

import asyncio
import aiohttp
import json
from datetime import datetime, timezone
import sys

# Backend URL from frontend .env
BACKEND_URL = "https://teamgrudge.preview.emergentagent.com/api"

class NotificationTester:
    def __init__(self):
        self.session = None
        self.users = {}  # Store user data and tokens
        self.teams = {}  # Store team data
        self.leagues = {}  # Store league data
        self.matches = {}  # Store match data
        self.notifications = {}  # Store notifications for verification
        
    async def setup_session(self):
        """Initialize HTTP session"""
        self.session = aiohttp.ClientSession()
        
    async def cleanup_session(self):
        """Close HTTP session"""
        if self.session:
            await self.session.close()
            
    async def make_request(self, method, endpoint, data=None, token=None, expected_status=None):
        """Make HTTP request with optional authentication"""
        url = f"{BACKEND_URL}{endpoint}"
        headers = {"Content-Type": "application/json"}
        
        if token:
            headers["Authorization"] = f"Bearer {token}"
            
        try:
            if method.upper() == "GET":
                async with self.session.get(url, headers=headers) as response:
                    response_data = await response.json()
                    if expected_status and response.status != expected_status:
                        print(f"❌ Expected status {expected_status}, got {response.status} for {method} {endpoint}")
                        print(f"Response: {response_data}")
                        return None
                    return response_data, response.status
                    
            elif method.upper() == "POST":
                async with self.session.post(url, json=data, headers=headers) as response:
                    response_data = await response.json()
                    if expected_status and response.status != expected_status:
                        print(f"❌ Expected status {expected_status}, got {response.status} for {method} {endpoint}")
                        print(f"Response: {response_data}")
                        return None
                    return response_data, response.status
                    
            elif method.upper() == "PUT":
                async with self.session.put(url, json=data, headers=headers) as response:
                    response_data = await response.json()
                    if expected_status and response.status != expected_status:
                        print(f"❌ Expected status {expected_status}, got {response.status} for {method} {endpoint}")
                        print(f"Response: {response_data}")
                        return None
                    return response_data, response.status
                    
            elif method.upper() == "DELETE":
                async with self.session.delete(url, headers=headers) as response:
                    response_data = await response.json()
                    if expected_status and response.status != expected_status:
                        print(f"❌ Expected status {expected_status}, got {response.status} for {method} {endpoint}")
                        print(f"Response: {response_data}")
                        return None
                    return response_data, response.status
                    
        except Exception as e:
            print(f"❌ Request failed: {method} {endpoint} - {str(e)}")
            return None, None
            
    async def register_user(self, name, email, password, dupr_rating=None):
        """Register a new user"""
        user_data = {
            "name": name,
            "email": email,
            "password": password
        }
        if dupr_rating:
            user_data["dupr_rating"] = dupr_rating
            
        response, status = await self.make_request("POST", "/auth/register", user_data, expected_status=200)
        if response:
            user_info = {
                "user_id": response["user_id"],
                "name": response["name"],
                "email": response["email"],
                "token": response["session_token"]
            }
            self.users[name] = user_info
            print(f"✅ User {name} registered successfully")
            return user_info
        return None
        
    async def create_team(self, user_name, team_name):
        """Create a team"""
        user = self.users[user_name]
        team_data = {"name": team_name}
        
        response, status = await self.make_request("POST", "/teams", team_data, user["token"], expected_status=200)
        if response:
            team_info = {
                "team_id": response["team_id"],
                "name": response["name"],
                "invite_code": response["invite_code"],
                "created_by": user["user_id"]
            }
            self.teams[team_name] = team_info
            print(f"✅ Team {team_name} created successfully")
            return team_info
        return None
        
    async def send_team_join_request(self, requester_name, invite_code):
        """Send team join request"""
        user = self.users[requester_name]
        request_data = {"invite_code": invite_code}
        
        response, status = await self.make_request("POST", "/teams/join-request", request_data, user["token"], expected_status=200)
        if response:
            print(f"✅ {requester_name} sent team join request successfully")
            return response
        return None
        
    async def get_team_join_requests(self, admin_name, team_name):
        """Get pending team join requests"""
        user = self.users[admin_name]
        team = self.teams[team_name]
        
        response, status = await self.make_request("GET", f"/teams/{team['team_id']}/join-requests", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Retrieved {len(response)} team join requests")
            return response
        return []
        
    async def respond_team_join_request(self, admin_name, team_name, request_id, action):
        """Respond to team join request"""
        user = self.users[admin_name]
        team = self.teams[team_name]
        response_data = {"action": action}
        
        response, status = await self.make_request("POST", f"/teams/{team['team_id']}/join-requests/{request_id}/respond", response_data, user["token"], expected_status=200)
        if response:
            print(f"✅ Team join request {action}d successfully")
            return response
        return None
        
    async def create_league(self, admin_name, league_name, team_name):
        """Create a league"""
        user = self.users[admin_name]
        team = self.teams[team_name]
        league_data = {
            "name": league_name,
            "team_id": team["team_id"]
        }
        
        response, status = await self.make_request("POST", "/leagues", league_data, user["token"], expected_status=200)
        if response:
            league_info = {
                "league_id": response["league_id"],
                "name": response["name"],
                "invite_code": response["invite_code"],
                "manager_id": user["user_id"]
            }
            self.leagues[league_name] = league_info
            print(f"✅ League {league_name} created successfully")
            return league_info
        return None
        
    async def send_league_join_request(self, admin_name, team_name, invite_code):
        """Send league join request"""
        user = self.users[admin_name]
        team = self.teams[team_name]
        request_data = {
            "invite_code": invite_code,
            "team_id": team["team_id"]
        }
        
        response, status = await self.make_request("POST", "/leagues/join-request", request_data, user["token"], expected_status=200)
        if response:
            print(f"✅ {team_name} sent league join request successfully")
            return response
        return None
        
    async def get_league_join_requests(self, manager_name, league_name):
        """Get pending league join requests"""
        user = self.users[manager_name]
        league = self.leagues[league_name]
        
        response, status = await self.make_request("GET", f"/leagues/{league['league_id']}/join-requests", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Retrieved {len(response)} league join requests")
            return response
        return []
        
    async def respond_league_join_request(self, manager_name, league_name, request_id, action):
        """Respond to league join request"""
        user = self.users[manager_name]
        league = self.leagues[league_name]
        response_data = {"action": action}
        
        response, status = await self.make_request("POST", f"/leagues/{league['league_id']}/join-requests/{request_id}/respond", response_data, user["token"], expected_status=200)
        if response:
            print(f"✅ League join request {action}d successfully")
            return response
        return None
        
    async def create_season(self, manager_name, league_name, season_name):
        """Create a season"""
        user = self.users[manager_name]
        league = self.leagues[league_name]
        season_data = {
            "name": season_name,
            "rounds_robin": 1,
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "sets_to_win": 1
        }
        
        response, status = await self.make_request("POST", f"/leagues/{league['league_id']}/seasons", season_data, user["token"], expected_status=200)
        if response:
            print(f"✅ Season {season_name} created successfully")
            # Store season info for later use
            self.leagues[league_name]["season_id"] = response["season_id"]
            return response
        return None
        
    async def get_matches(self, user_name, season_id):
        """Get matches for a season"""
        user = self.users[user_name]
        
        response, status = await self.make_request("GET", f"/seasons/{season_id}/matches", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Retrieved {len(response)} matches")
            return response
        return []
        
    async def schedule_match(self, user_name, match_id, date, time, location):
        """Schedule a match"""
        user = self.users[user_name]
        schedule_data = {
            "date": date,
            "time": time,
            "location": location
        }
        
        response, status = await self.make_request("PUT", f"/matches/{match_id}/schedule", schedule_data, user["token"], expected_status=200)
        if response:
            print(f"✅ Match scheduled successfully")
            return response
        return None
        
    async def submit_match_score(self, user_name, match_id, home_score, away_score):
        """Submit match score"""
        user = self.users[user_name]
        score_data = {
            "home_final_score": home_score,
            "away_final_score": away_score
        }
        
        response, status = await self.make_request("POST", f"/matches/{match_id}/score", score_data, user["token"], expected_status=200)
        if response:
            print(f"✅ Match score submitted successfully")
            return response
        return None
        
    async def confirm_match_score(self, user_name, match_id):
        """Confirm match score"""
        user = self.users[user_name]
        
        response, status = await self.make_request("POST", f"/matches/{match_id}/confirm-score", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Match score confirmed successfully")
            return response
        return None
        
    async def get_notifications(self, user_name):
        """Get user notifications"""
        user = self.users[user_name]
        
        response, status = await self.make_request("GET", "/notifications", token=user["token"], expected_status=200)
        if response:
            self.notifications[user_name] = response
            print(f"✅ Retrieved {len(response)} notifications for {user_name}")
            return response
        return []
        
    async def get_unread_count(self, user_name):
        """Get unread notification count"""
        user = self.users[user_name]
        
        response, status = await self.make_request("GET", "/notifications/unread-count", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Unread count for {user_name}: {response['count']}")
            return response["count"]
        return 0
        
    async def mark_notification_read(self, user_name, notification_id):
        """Mark single notification as read"""
        user = self.users[user_name]
        
        response, status = await self.make_request("POST", f"/notifications/{notification_id}/read", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Notification marked as read")
            return response
        return None
        
    async def mark_all_read(self, user_name):
        """Mark all notifications as read"""
        user = self.users[user_name]
        
        response, status = await self.make_request("POST", "/notifications/read-all", token=user["token"], expected_status=200)
        if response:
            print(f"✅ All notifications marked as read for {user_name}")
            return response
        return None
        
    async def delete_notification(self, user_name, notification_id):
        """Delete single notification"""
        user = self.users[user_name]
        
        response, status = await self.make_request("DELETE", f"/notifications/{notification_id}", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Notification deleted")
            return response
        return None
        
    async def clear_read_notifications(self, user_name):
        """Clear all read notifications"""
        user = self.users[user_name]
        
        response, status = await self.make_request("DELETE", "/notifications/clear-read", token=user["token"], expected_status=200)
        if response:
            print(f"✅ Read notifications cleared for {user_name}")
            return response
        return None
        
    def verify_notification_structure(self, notification, expected_type, expected_data_keys):
        """Verify notification has correct structure and data"""
        required_fields = ["notification_id", "type", "title", "body", "data", "read", "created_at"]
        
        for field in required_fields:
            if field not in notification:
                print(f"❌ Missing required field '{field}' in notification")
                return False
                
        if notification["type"] != expected_type:
            print(f"❌ Expected notification type '{expected_type}', got '{notification['type']}'")
            return False
            
        for key in expected_data_keys:
            if key not in notification["data"]:
                print(f"❌ Missing expected data key '{key}' in notification data")
                return False
                
        print(f"✅ Notification structure verified for type '{expected_type}'")
        return True
        
    async def run_comprehensive_test(self):
        """Run comprehensive notification testing"""
        print("🚀 Starting Comprehensive Notification Testing")
        print("=" * 60)
        
        try:
            await self.setup_session()
            
            # Test 1: User Registration
            print("\n📝 Test 1: User Registration")
            import time
            timestamp = int(time.time())
            alice = await self.register_user("Alice", f"alice{timestamp}@test.com", "password123", 4.5)
            bob = await self.register_user("Bob", f"bob{timestamp}@test.com", "password123", 3.8)
            charlie = await self.register_user("Charlie", f"charlie{timestamp}@test.com", "password123", 4.2)
            
            if not all([alice, bob, charlie]):
                print("❌ User registration failed")
                return False
                
            # Test 2: Team Creation and Join Request Notifications
            print("\n🏆 Test 2: Team Join Request Notifications")
            team_alpha = await self.create_team("Alice", "Team Alpha")
            if not team_alpha:
                print("❌ Team creation failed")
                return False
                
            # Bob sends join request
            await self.send_team_join_request("Bob", team_alpha["invite_code"])
            
            # Alice should receive join_request notification
            alice_notifications = await self.get_notifications("Alice")
            join_request_notification = None
            for notif in alice_notifications:
                if notif["type"] == "join_request":
                    join_request_notification = notif
                    break
                    
            if not join_request_notification:
                print("❌ Alice did not receive join_request notification")
                return False
                
            if not self.verify_notification_structure(join_request_notification, "join_request", ["team_id"]):
                return False
                
            # Approve join request
            join_requests = await self.get_team_join_requests("Alice", "Team Alpha")
            if join_requests:
                await self.respond_team_join_request("Alice", "Team Alpha", join_requests[0]["request_id"], "approve")
                
            # Test 3: League Creation and Join Request Notifications
            print("\n🏅 Test 3: League Join Request Notifications")
            league = await self.create_league("Alice", "Elite League", "Team Alpha")
            if not league:
                print("❌ League creation failed")
                return False
                
            # Charlie creates team and sends league join request
            team_beta = await self.create_team("Charlie", "Team Beta")
            if not team_beta:
                print("❌ Team Beta creation failed")
                return False
                
            await self.send_league_join_request("Charlie", "Team Beta", league["invite_code"])
            
            # Alice should receive league_join notification
            alice_notifications = await self.get_notifications("Alice")
            league_join_notification = None
            for notif in alice_notifications:
                if notif["type"] == "league_join":
                    league_join_notification = notif
                    break
                    
            if not league_join_notification:
                print("❌ Alice did not receive league_join notification")
                return False
                
            if not self.verify_notification_structure(league_join_notification, "league_join", ["league_id"]):
                return False
                
            # Approve league join request
            league_requests = await self.get_league_join_requests("Alice", "Elite League")
            if league_requests:
                await self.respond_league_join_request("Alice", "Elite League", league_requests[0]["request_id"], "approve")
                
            # Test 4: Match Assignment Notifications
            print("\n⚽ Test 4: Match Assignment Notifications")
            season = await self.create_season("Alice", "Elite League", "Season 1")
            if not season:
                print("❌ Season creation failed")
                return False
                
            # Get matches using season_id
            season_id = self.leagues["Elite League"]["season_id"]
            matches = await self.get_matches("Alice", season_id)
            if not matches:
                print("❌ No matches found")
                return False
                
            match_id = matches[0]["match_id"]
            self.matches["match1"] = matches[0]
            
            # Schedule match (should trigger match_assignment notifications)
            await self.schedule_match("Alice", match_id, "2024-12-25", "10:00", "Central Court")
            
            # Check for match_assignment notifications
            alice_notifications = await self.get_notifications("Alice")
            bob_notifications = await self.get_notifications("Bob")
            charlie_notifications = await self.get_notifications("Charlie")
            
            match_assignment_found = False
            for user_notifications in [alice_notifications, bob_notifications, charlie_notifications]:
                for notif in user_notifications:
                    if notif["type"] == "match_assignment":
                        if self.verify_notification_structure(notif, "match_assignment", ["match_id"]):
                            match_assignment_found = True
                            break
                            
            if not match_assignment_found:
                print("❌ No match_assignment notifications found")
                return False
                
            # Test 5: Match Result Notifications
            print("\n🏁 Test 5: Match Result Notifications")
            
            # Submit and confirm match score
            await self.submit_match_score("Alice", match_id, 3, 2)
            await self.confirm_match_score("Charlie", match_id)
            
            # Check for match_result notifications
            alice_notifications = await self.get_notifications("Alice")
            bob_notifications = await self.get_notifications("Bob")
            charlie_notifications = await self.get_notifications("Charlie")
            
            match_result_found = False
            for user_notifications in [alice_notifications, bob_notifications, charlie_notifications]:
                for notif in user_notifications:
                    if notif["type"] == "match_result":
                        if self.verify_notification_structure(notif, "match_result", ["match_id", "league_id"]):
                            match_result_found = True
                            break
                            
            if not match_result_found:
                print("❌ No match_result notifications found")
                return False
                
            # Test 6: Notification Management Operations
            print("\n🔧 Test 6: Notification Management Operations")
            
            # Test unread count
            unread_count = await self.get_unread_count("Alice")
            print(f"Alice has {unread_count} unread notifications")
            
            # Get Alice's notifications for management testing
            alice_notifications = await self.get_notifications("Alice")
            if not alice_notifications:
                print("❌ No notifications found for management testing")
                return False
                
            # Test mark single notification as read
            first_notification = alice_notifications[0]
            await self.mark_notification_read("Alice", first_notification["notification_id"])
            
            # Verify unread count decreased
            new_unread_count = await self.get_unread_count("Alice")
            if new_unread_count != unread_count - 1:
                print(f"❌ Unread count should be {unread_count - 1}, got {new_unread_count}")
                return False
                
            # Test mark all as read
            await self.mark_all_read("Alice")
            final_unread_count = await self.get_unread_count("Alice")
            if final_unread_count != 0:
                print(f"❌ All notifications should be read, but unread count is {final_unread_count}")
                return False
                
            # Test delete single notification
            alice_notifications = await self.get_notifications("Alice")
            if alice_notifications:
                notification_to_delete = alice_notifications[0]
                await self.delete_notification("Alice", notification_to_delete["notification_id"])
                
                # Verify notification was deleted
                updated_notifications = await self.get_notifications("Alice")
                deleted_notification_found = any(
                    n["notification_id"] == notification_to_delete["notification_id"] 
                    for n in updated_notifications
                )
                if deleted_notification_found:
                    print("❌ Notification was not deleted")
                    return False
                    
            # Test clear read notifications
            clear_result = await self.clear_read_notifications("Alice")
            if not clear_result:
                print("❌ Clear read notifications failed")
                return False
                
            print("\n🎉 ALL NOTIFICATION TESTS PASSED!")
            print("=" * 60)
            print("✅ join_request notifications working with team_id")
            print("✅ league_join notifications working with league_id")
            print("✅ match_assignment notifications working with match_id")
            print("✅ match_result notifications working with match_id and league_id")
            print("✅ GET /api/notifications working")
            print("✅ GET /api/notifications/unread-count working")
            print("✅ POST /api/notifications/{id}/read working")
            print("✅ POST /api/notifications/read-all working")
            print("✅ DELETE /api/notifications/{id} working")
            print("✅ DELETE /api/notifications/clear-read working")
            
            return True
            
        except Exception as e:
            print(f"❌ Test failed with exception: {str(e)}")
            import traceback
            traceback.print_exc()
            return False
            
        finally:
            await self.cleanup_session()

async def main():
    """Main test function"""
    tester = NotificationTester()
    success = await tester.run_comprehensive_test()
    
    if success:
        print("\n🎯 NOTIFICATION TESTING COMPLETED SUCCESSFULLY!")
        sys.exit(0)
    else:
        print("\n💥 NOTIFICATION TESTING FAILED!")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())